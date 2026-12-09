// Pet AI through the Claude API. Without ANTHROPIC_API_KEY the game falls back to canned lines.
import Anthropic from '@anthropic-ai/sdk';

const MODEL = process.env.PET_MODEL || 'claude-haiku-5-5';
const client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;

export const aiEnabled = () => !!client;

export interface AiResult { text: string | null; usage?: { input: number; output: number }; ms: number }

/** One short reply. Returns text null on any failure or refusal so callers can fall back. */
export async function petReply(system: string, prompt: string, timeoutMs = 12000): Promise<AiResult> {
  const t0 = Date.now();
  if (!client) return { text: null, ms: 0 };
  try {
    const r = await client.messages.create(
      {
        model: MODEL,
        max_tokens: 1024,
        system,
        output_config: { effort: 'low' },
        messages: [{ role: 'user', content: prompt }],
      },
      { timeout: timeoutMs, maxRetries: 1 },
    );
    const usage = { input: r.usage.input_tokens, output: r.usage.output_tokens };
    if (r.stop_reason === 'refusal') return { text: null, usage, ms: Date.now() - t0 };
    const text = r.content.map(b => (b.type === 'text' ? b.text : '')).join('').trim();
    return { text: text || null, usage, ms: Date.now() - t0 };
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) console.warn('[ai] rate limited');
    else if (e instanceof Anthropic.APIError) console.warn('[ai] api error', e.status, e.message);
    else console.warn('[ai] failed', (e as Error).message);
    return { text: null, ms: Date.now() - t0 };
  }
}
