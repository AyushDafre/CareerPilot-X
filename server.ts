import 'dotenv/config';
import crypto from 'crypto';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseProjectId: string = fs.existsSync(firebaseConfigPath)
  ? JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')).projectId || ''
  : '';

interface VerifiedTokenClaims {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthedRequest extends Request {
  authUser?: VerifiedTokenClaims;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Cache Google public X.509 certificates for Firebase ID token verification
let cachedCerts: Record<string, string> = {};
let certsExpireAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (Object.keys(cachedCerts).length > 0 && now < certsExpireAt) {
    return cachedCerts;
  }

  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error('Unable to retrieve Firebase verification certificates.');
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = (await res.json()) as Record<string, string>;
  certsExpireAt = now + maxAgeSeconds * 1000;
  return cachedCerts;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf-8')) as T;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedTokenClaims> {
  if (!firebaseProjectId) {
    throw new Error('Firebase project configuration missing on server.');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token signature algorithm.');
  }

  const certs = await getFirebasePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Token signing key not recognized.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const sigNormalized = signatureB64.replace(/-/g, '+').replace(/_/g, '/');
  const sigPadded = sigNormalized.padEnd(
    sigNormalized.length + ((4 - (sigNormalized.length % 4)) % 4),
    '='
  );
  const signatureValid = verifier.verify(certPem, Buffer.from(sigPadded, 'base64'));
  if (!signatureValid) {
    throw new Error('Invalid authentication token signature.');
  }

  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    exp?: number;
    iat?: number;
    sub?: string;
    email?: string;
    email_verified?: boolean;
  }>(payloadB64);

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== firebaseProjectId) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Authentication session expired. Please sign in again.');
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Token issued-at timestamp invalid.');
  }
  if (!payload.sub || payload.sub.length > 128) {
    throw new Error('Invalid token subject.');
  }

  return {
    uid: payload.sub,
    email: payload.email || '',
    emailVerified: payload.email_verified === true,
  };
}

// Per-UID sliding window rate limiter (25 requests / 60 seconds)
const rateBuckets = new Map<string, number[]>();
function isRateLimited(uid: string): boolean {
  const now = Date.now();
  const windowStart = now - 60_000;
  const recent = (rateBuckets.get(uid) || []).filter((ts) => ts > windowStart);
  if (recent.length >= 25) {
    rateBuckets.set(uid, recent);
    return true;
  }
  recent.push(now);
  rateBuckets.set(uid, recent);
  return false;
}

async function requireVerifiedFirebaseAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  try {
    const claims = await verifyFirebaseIdToken(token);
    if (!claims.emailVerified) {
      res.status(403).json({
        error: 'Your account email must be verified before using verification endpoints.',
      });
      return;
    }
    if (isRateLimited(claims.uid)) {
      res.status(429).json({
        error: 'Too many requests. Please wait one minute before retrying.',
      });
      return;
    }
    req.authUser = claims;
    next();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid authentication session.';
    res.status(401).json({ error: msg });
  }
}

interface GitHubRepoResponse {
  full_name: string;
  description: string | null;
  html_url: string;
  default_branch: string;
  stargazers_count: number;
  forks_count: number;
  language: string | null;
  pushed_at: string;
  private: boolean;
  owner?: {
    login: string;
    type: string;
  };
}

interface GitHubCommitItem {
  sha: string;
  commit: {
    message: string;
    author: {
      name: string;
      date: string;
    };
  };
  author?: {
    login: string;
  } | null;
}

function parseGitHubRepoUrl(rawUrl: string): { owner: string; repo: string } | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password || parsed.port) {
      return null;
    }
    if (parsed.hostname !== 'github.com' && parsed.hostname !== 'www.github.com') {
      return null;
    }
    const parts = parsed.pathname
      .replace(/^\/+|\/+$/g, '')
      .split('/')
      .filter(Boolean);
    if (parts.length < 2) {
      return null;
    }
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, '');
    if (
      owner.length > 64 ||
      repo.length > 100 ||
      !/^[a-zA-Z0-9_.-]+$/.test(owner) ||
      !/^[a-zA-Z0-9_.-]+$/.test(repo)
    ) {
      return null;
    }
    return { owner, repo };
  } catch {
    return null;
  }
}

interface CompactCredentialInput {
  category: string;
  title: string;
  organization: string;
  summary: string;
  techStack: string[];
  verificationSeal?: string;
}

function sanitizeCredentialsArray(raw: unknown): CompactCredentialInput[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 15).map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      category: typeof obj.category === 'string' ? obj.category.slice(0, 32) : 'project',
      title: typeof obj.title === 'string' ? obj.title.slice(0, 140) : '',
      organization: typeof obj.organization === 'string' ? obj.organization.slice(0, 140) : '',
      summary: typeof obj.summary === 'string' ? obj.summary.slice(0, 600) : '',
      techStack: Array.isArray(obj.techStack)
        ? obj.techStack
            .filter((t): t is string => typeof t === 'string')
            .slice(0, 12)
            .map((t) => t.slice(0, 40))
        : [],
      verificationSeal:
        typeof obj.verificationSeal === 'string' ? obj.verificationSeal.slice(0, 80) : '',
    };
  });
}

function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Please check your Gemini API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini quota limit reached. Please retry shortly or check Settings > Secrets.',
    };
  }
  return { status: 500, message: raw || 'AI request failed.' };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'careerpilot-x', timestamp: new Date().toISOString() });
  });

  // Real GitHub REST API repository verification probe (authenticated + SSRF-locked)
  app.post(
    '/api/verify/github-check',
    requireVerifiedFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const repoUrl = typeof req.body?.repoUrl === 'string' ? req.body.repoUrl : '';
      const parsed = parseGitHubRepoUrl(repoUrl);
      if (!parsed) {
        res.status(400).json({
          error:
            'Provide a valid HTTPS public GitHub repository URL (e.g., https://github.com/owner/repository).',
        });
        return;
      }

      const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'CareerPilotX-Verification-Inspector',
      };

      try {
        const repoRes = await fetch(
          `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`,
          { headers }
        );

        if (repoRes.status === 404) {
          res.status(404).json({
            error: `Repository ${parsed.owner}/${parsed.repo} was not found or is private.`,
          });
          return;
        }

        if (!repoRes.ok) {
          res.status(repoRes.status).json({
            error: `GitHub API returned status ${repoRes.status}. Manual verification of the URL is required.`,
          });
          return;
        }

        const repoData = (await repoRes.json()) as GitHubRepoResponse;

        let recentCommits: Array<{ sha: string; author: string; date: string; message: string }> =
          [];
        try {
          const commitsRes = await fetch(
            `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/commits?per_page=5`,
            { headers }
          );
          if (commitsRes.ok) {
            const commitsJson = (await commitsRes.json()) as GitHubCommitItem[];
            recentCommits = commitsJson.map((c) => ({
              sha: c.sha.slice(0, 7),
              author: c.author?.login || c.commit.author.name,
              date: c.commit.author.date,
              message: c.commit.message.split('\n')[0].slice(0, 100),
            }));
          }
        } catch {
          // Non-fatal if commits endpoint fails on empty repository
        }

        const summary = `${repoData.full_name} · ${repoData.language || 'Multi-language'} · ${repoData.stargazers_count} stars · ${recentCommits.length} recent commits checked`;

        res.json({
          fullName: repoData.full_name,
          description: repoData.description || '',
          htmlUrl: repoData.html_url,
          defaultBranch: repoData.default_branch,
          stars: repoData.stargazers_count,
          forks: repoData.forks_count,
          language: repoData.language || 'Unspecified',
          pushedAt: repoData.pushed_at,
          ownerLogin: repoData.owner?.login || parsed.owner,
          ownerType: repoData.owner?.type || 'User',
          recentCommits,
          summary,
          checkedAt: new Date().toISOString(),
        });
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'GitHub network lookup failed';
        res.status(502).json({ error: msg });
      }
    }
  );

  // 1. Grounded Resume Bullet Refiner (Gemini 4 Hydrogen)
  app.post(
    '/api/ai/refine-bullets',
    requireVerifiedFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const title =
        typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
      const organization =
        typeof req.body?.organization === 'string'
          ? req.body.organization.trim().slice(0, 140)
          : '';
      const summary =
        typeof req.body?.summary === 'string' ? req.body.summary.trim().slice(0, 1200) : '';

      if (!title || summary.length < 10) {
        res.status(400).json({
          error:
            'Enter a credential title and at least 10 characters of factual summary before refining.',
        });
        return;
      }

      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Title: ${title}\nOrganization: ${organization}\nFactual Summary: ${summary}`,
          config: {
            systemInstruction:
              'Rewrite the factual summary into 3 concise resume bullet points (max 180 characters each). STRICT RULE: Never invent metrics, percentages, users, revenue, awards, or technologies not explicitly stated in the source text. Only improve clarity and action verbs.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
        });

        const parsed = JSON.parse((response.text ?? '[]').trim());
        const bullets = Array.isArray(parsed)
          ? parsed
              .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
              .slice(0, 4)
              .map((item) => item.trim().slice(0, 240))
          : [];

        res.json({ bullets });
      } catch (error) {
        const mapped = formatGeminiError(error);
        res.status(mapped.status).json({ error: mapped.message });
      }
    }
  );

  // 2. AI Job Fit & Skill-Gap Analyzer (strictly grounded on verified credentials)
  app.post(
    '/api/ai/job-match',
    requireVerifiedFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const targetRole =
        typeof req.body?.targetRole === 'string' ? req.body.targetRole.trim().slice(0, 140) : '';
      const jobDescription =
        typeof req.body?.jobDescription === 'string'
          ? req.body.jobDescription.trim().slice(0, 4000)
          : '';
      const verifiedCredentials = sanitizeCredentialsArray(req.body?.verifiedCredentials);

      if (!targetRole || jobDescription.length < 20) {
        res.status(400).json({
          error: 'Provide a target role title and at least 20 characters of job description.',
        });
        return;
      }

      if (verifiedCredentials.length === 0) {
        res.status(400).json({
          error:
            'At least one verified credential is required before running a grounded job-fit analysis.',
        });
        return;
      }

      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: JSON.stringify({
            targetRole,
            jobDescription,
            verifiedCredentials,
          }),
          config: {
            systemInstruction:
              'You are an objective career advisor. Compare the target job description strictly against the candidate verifiedCredentials list. NEVER assume or hallucinate unverified skills or past jobs. Provide concrete matchedSkills proven in verifiedCredentials, missingSkills required by the job, a 3-sentence tailoredPitch grounded strictly in verified facts, and 3 actionableProjects the candidate could genuinely build and verify to close the gaps.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                matchedSkills: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Skills explicitly backed by the verified credentials.',
                },
                missingSkills: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Job requirements not yet backed by verified credentials.',
                },
                tailoredPitch: {
                  type: Type.STRING,
                  description: '3-sentence summary grounded strictly in verified credentials.',
                },
                actionableProjects: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      rationale: { type: Type.STRING },
                      suggestedStack: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
            },
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim());
        res.json(parsed);
      } catch (error) {
        const mapped = formatGeminiError(error);
        res.status(mapped.status).json({ error: mapped.message });
      }
    }
  );

  // 3. AI Technical Mock Interview Simulator (grounded on a selected verified credential)
  app.post(
    '/api/ai/mock-interview',
    requireVerifiedFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const credentialList = sanitizeCredentialsArray([req.body?.credential]);
      const credential = credentialList[0];
      const question =
        typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 600) : '';
      const candidateAnswer =
        typeof req.body?.candidateAnswer === 'string'
          ? req.body.candidateAnswer.trim().slice(0, 2000)
          : '';

      if (!credential || !credential.title) {
        res.status(400).json({ error: 'Select a verified credential to start interview practice.' });
        return;
      }

      const isFirstTurn = !question && !candidateAnswer;

      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: isFirstTurn
            ? `Start a technical interview based strictly on this verified credential:\n${JSON.stringify(credential)}`
            : `Verified Credential:\n${JSON.stringify(credential)}\n\nPrevious Question: ${question}\nCandidate Answer: ${candidateAnswer}`,
          config: {
            systemInstruction: isFirstTurn
              ? 'You are a senior engineering interviewer. Ask ONE sharp, practical technical question grounded directly in the architecture, stack, and deliverables of the candidate verified credential. Leave strengths and coachingFeedback empty on this opening turn.'
              : 'You are a senior engineering interviewer. Evaluate the candidateAnswer objectively against the question and the verified credential. Provide concise strengths, concrete technical coachingFeedback (what was missed or could be sharper), and ONE deeper followUpQuestion.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                strengths: { type: Type.STRING },
                coachingFeedback: { type: Type.STRING },
                followUpQuestion: { type: Type.STRING },
              },
            },
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim());
        res.json(parsed);
      } catch (error) {
        const mapped = formatGeminiError(error);
        res.status(mapped.status).json({ error: mapped.message });
      }
    }
  );

  // 4. Verified Cover Letter & Recruiter Outreach Generator
  app.post(
    '/api/ai/cover-letter',
    requireVerifiedFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const candidateName =
        typeof req.body?.candidateName === 'string'
          ? req.body.candidateName.trim().slice(0, 120)
          : 'Candidate';
      const companyName =
        typeof req.body?.companyName === 'string'
          ? req.body.companyName.trim().slice(0, 120)
          : '';
      const targetRole =
        typeof req.body?.targetRole === 'string' ? req.body.targetRole.trim().slice(0, 140) : '';
      const tone =
        req.body?.tone === 'concise_outreach' ? 'concise_outreach' : 'formal_cover_letter';
      const verifiedCredentials = sanitizeCredentialsArray(req.body?.verifiedCredentials);

      if (!companyName || !targetRole) {
        res.status(400).json({ error: 'Provide both target company and role title.' });
        return;
      }
      if (verifiedCredentials.length === 0) {
        res.status(400).json({
          error: 'At least one verified credential is required to generate an outreach draft.',
        });
        return;
      }

      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: JSON.stringify({
            candidateName,
            companyName,
            targetRole,
            tone,
            verifiedCredentials,
          }),
          config: {
            systemInstruction:
              tone === 'concise_outreach'
                ? 'Write a crisp, high-signal 120-word recruiter outreach message for the candidate. Reference ONLY verified credentials from verifiedCredentials and include their Verification Seal IDs in parentheses as proof. Do not invent unverified claims.'
                : 'Write a clean, executive 3-paragraph cover letter tailored to companyName and targetRole. Reference ONLY verified credentials from verifiedCredentials and cite their Verification Seal IDs in parentheses as verifiable proof. Do not invent unverified experience or metrics.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                subjectLine: { type: Type.STRING },
                body: { type: Type.STRING },
              },
            },
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim());
        res.json(parsed);
      } catch (error) {
        const mapped = formatGeminiError(error);
        res.status(mapped.status).json({ error: mapped.message });
      }
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CareerPilot X server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start CareerPilot X server:', err);
  process.exit(1);
});
