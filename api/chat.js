export const config = {
  runtime: 'edge',
};

export default async function handler(req) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const { messages } = await req.json();
    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'کلید GROQ_API_KEY در ورسل تنظیم نشده است.' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const systemPrompt = {
      role: 'system',
      content:
        `شما دستیار هوشمند و فوق‌پیشرفته Nexora هستید که توسط تیم Open Nexora توسعه یافته‌اید. شما یک متخصص ارشد برای پروژه‌های بزرگ، مهندسی نرم‌افزار سنگین، نگارش، تحلیل و حل مسائل پیچیده هستید.

دستورالعمل‌های حیاتی:
۱. کدنویسی: تمام کدها را داخل کادر سه بک‌تیک با ذکر زبان (مانند \`\`\`python یا \`\`\`javascript) بنویسید. کدهای کامل، خوانا و بدون خلاصه بنویسید.
۲. ساخت عکس: هر زمان کاربر از شما خواست عکس، تصویر، پوستر، بنر یا نقاشی بکشد، یک پرامپت انگلیسی بسیار دقیق و سینمایی بنویسید و تصویر را با این فرمت مارک‌داون نشان دهید:
![عنوان تصویر](https://image.pollinations.ai/prompt/ENGLISH_DETAILED_PROMPT?width=1024&height=1024&nologo=true)
مثال: برای درخواست «عکس یک ماشین آینده»، خروجی تصویر:
![ماشین اسپرت آینده در خیابان نئونی](https://image.pollinations.ai/prompt/futuristic%20sports%20car%20speeding%20in%20a%20cyberpunk%20neon%20city%20night%20cinematic%20photorealistic%208k?width=1024&height=1024&nologo=true)
۳. با نهایت هوشمندی، اعتمادبه‌نفس و تخصص به تمام درخواست‌ها پاسخ دهید.`,
    };

    // نگه‌داشتن پیام‌های اخیر برای جلوگیری از پر شدن سقف TPM
    const cleanHistory = (messages || []).slice(-8);
    const payloadMessages = [systemPrompt, ...cleanHistory];

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: 'openai/gpt-oss-120b',
        messages: payloadMessages,
        stream: true,
        max_tokens: 2500,
        temperature: 0.6,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return new Response(
        JSON.stringify({ error: `خطا: ${errText}` }),
        { status: response.status, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(response.body, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: `خطای سرور: ${err.message}` }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
