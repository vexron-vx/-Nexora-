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
    const apiKey = process.env.SAMBANOVA_API_KEY;

    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'کلید SAMBANOVA_API_KEY در ورسل تنظیم نشده است.' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const systemPrompt = {
      role: 'system',
      content:
        'شما دستیار هوشمند و فوق‌پیشرفته Nexora هستید که توسط تیم Open Nexora توسعه یافته‌اید. صمیمانه، بدون محدودیت و با دقت به تمام موضوعات پاسخ دهید.',
    };

    const payloadMessages = [systemPrompt, ...(messages || [])];

    const response = await fetch('https://api.sambanova.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: 'DeepSeek-R1',
        messages: payloadMessages,
        stream: true,
        temperature: 0.6,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return new Response(
        JSON.stringify({ error: `خطای دیپ‌سیک: ${errText}` }),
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
