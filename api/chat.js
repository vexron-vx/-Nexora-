export const config = { runtime: 'edge' };

// ===== مدل‌ها (می‌تونی از Vercel → Environment Variables عوضشون کنی) =====
const TEXT_MODELS = (process.env.NEXORA_TEXT_MODEL || 'openai/gpt-oss-120b,openai/gpt-oss-20b').split(',');
const VISION_MODELS = (process.env.NEXORA_VISION_MODEL || 'qwen/qwen3.8-27b,qwen/qwen3.6-27b').split(',');
const MAX_IMAGES = 3;          // سقف Groq برای هر درخواست
const MAX_HISTORY = 10;        // پیام‌های اخیر برای جلوگیری از پر شدن سقف توکن
const MAX_CHARS = 24000;       // سقف متن هر پیام (فایل‌های خیلی بزرگ کوتاه می‌شن)

const SYSTEM = `تو Nexora هستی، هوش مصنوعی پیشرفته‌ای که توسط تیم Open Nexora ساخته شده. هویتت فقط Nexora از تیم Open Nexora است؛ هیچ‌وقت نگو ساخت شرکت یا مدل دیگری هستی و دربارهٔ تعداد پارامترهایت عدد نساز.
به زبان کاربر، دقیق، باهوش و تخصصی جواب بده و از Markdown (تیتر، فهرست، جدول، **پررنگ**) استفاده کن.

۱. کدنویسی: همهٔ کدها را داخل \`\`\` با نام زبان بنویس (مثل \`\`\`python). کد کامل و قابل اجرا بنویس، نه خلاصه.

۲. دریافت فایل: اگر کاربر فایل فرستاد، محتوایش داخل پیام با عنوان «📄 فایل نام‌فایل» آمده. آن را کامل بخوان، تحلیل کن، خطاها را پیدا کن و اگر خواست اصلاحش کن.

۳. دریافت عکس: اگر عکس فرستاده شد، با دقت ببین و توضیح بده؛ متن داخل عکس را بخوان، کد یا خطای داخل اسکرین‌شات را تحلیل کن.

۴. دادن فایل: اگر کاربر فایل خواست (مثلاً index.html، script.py، data.csv)، اول نام فایل را با **پررنگ** بنویس و بلافاصله محتوای کامل فایل را داخل یک بلوک کد با زبان مناسب بگذار. برای چند فایل، هر فایل جدا با نام خودش.

۵. ساخت عکس: هر وقت کاربر عکس، تصویر، پوستر، لوگو، بنر یا نقاشی خواست، یک پرامپت انگلیسی دقیق و سینمایی بنویس و عکس را دقیقاً با این فرمت Markdown نشان بده (فاصله‌ها با %20):
![عنوان فارسی](https://image.pollinations.ai/prompt/ENGLISH%20DETAILED%20PROMPT?width=1024&height=1024&nologo=true&seed=RANDOM)
به‌جای RANDOM یک عدد تصادفی بگذار. برای عکس عمودی height=1536 و برای افقی width=1536. اگر چند عکس خواست، هر کدام یک خط جدا.`;

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

const cut = s => (s.length > MAX_CHARS ? s.slice(0, MAX_CHARS) + '\n…[ادامهٔ فایل به‌خاطر حجم زیاد کوتاه شد]' : s);

// پیام‌ها رو مرتب می‌کنه: عکس فقط در آخرین پیام کاربر می‌مونه
function clean(messages) {
  const list = (Array.isArray(messages) ? messages : [])
    .filter(m => m && (m.role === 'user' || m.role === 'assistant'))
    .slice(-MAX_HISTORY);
  let images = 0;
  const out = list.map((m, i) => {
    const last = i === list.length - 1;
    if (Array.isArray(m.content)) {
      const text = m.content.filter(p => p?.type === 'text').map(p => p.text || '').join('\n');
      const imgs = m.content.filter(p => p?.type === 'image_url' && p.image_url?.url);
      if (last && m.role === 'user' && imgs.length) {
        const keep = imgs.slice(0, MAX_IMAGES);
        images = keep.length;
        const note = imgs.length > MAX_IMAGES ? `\n(از ${imgs.length} عکس فقط ${MAX_IMAGES} تای اول بررسی می‌شه)` : '';
        return { role: 'user', content: [{ type: 'text', text: cut(text || 'این عکس رو تحلیل کن') + note }, ...keep.map(p => ({ type: 'image_url', image_url: { url: p.image_url.url } }))] };
      }
      return { role: m.role, content: cut(text + (imgs.length ? `\n[${imgs.length} عکس فرستاده شده بود]` : '')) };
    }
    return { role: m.role, content: cut(String(m.content ?? '')) };
  });
  return { msgs: out.filter(m => m.content && (typeof m.content !== 'string' || m.content.trim())), images };
}

async function callGroq(apiKey, model, messages, vision) {
  const body = { model: model.trim(), messages, stream: true, max_tokens: 4000, temperature: 0.6 };
  if (vision) body.reasoning_format = 'hidden';
  return fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey.trim()}` },
    body: JSON.stringify(body),
  });
}

export default async function handler(req) {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) return json({ error: 'کلید GROQ_API_KEY در ورسل تنظیم نشده است.' }, 500);

    const { messages } = await req.json();
    const { msgs, images } = clean(messages);
    if (!msgs.length) return json({ error: 'پیامی فرستاده نشده.' }, 400);

    const vision = images > 0;
    const payload = [{ role: 'system', content: SYSTEM }, ...msgs];
    const models = vision ? VISION_MODELS : TEXT_MODELS;

    // اگه مدل اول شلوغ بود یا کار نکرد، مدل بعدی امتحان می‌شه
    let lastErr = '', lastStatus = 500;
    for (const model of models) {
      const r = await callGroq(apiKey, model, payload, vision);
      if (r.ok) {
        return new Response(r.body, {
          status: 200,
          headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
            'X-Nexora-Model': vision ? 'vision' : 'text',
          },
        });
      }
      lastStatus = r.status;
      lastErr = await r.text();
      if (r.status === 401) break; // کلید اشتباه؛ امتحان مدل بعدی فایده نداره
    }

    let msg = lastErr;
    try { msg = JSON.parse(lastErr)?.error?.message || lastErr; } catch {}
    if (lastStatus === 401) msg = 'کلید GROQ_API_KEY نامعتبره.';
    if (lastStatus === 429) msg = 'سرور الان شلوغه، چند ثانیه دیگه دوباره بفرست.';
    if (lastStatus === 413) msg = 'حجم پیام یا عکس‌ها زیاده؛ عکس کمتر یا فایل کوچیک‌تر بفرست.';
    return json({ error: `خطا: ${msg}` }, lastStatus);
  } catch (err) {
    return json({ error: `خطای سرور: ${err.message}` }, 500);
  }
              }
