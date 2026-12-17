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
    const token = process.env.GITHUB_TOKEN;

    if (!token) {
      return new Response(
        JSON.stringify({ error: 'کلید دسترسی در ورسل تنظیم نشده است.' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const systemPrompt = {
      role: 'system',
      content:
        'شما دستیار هوشمند و پیشرفته Nexora هستید که توسط تیم Open Nexora توسعه یافته‌اید. آزاد، دقیق، صمیمانه و به همه موضوعات پاسخ دهید.',
    };

    const payloadMessages = [systemPrompt, ...(messages || [])];

    const response = await fetch('https://models.inference.ai.azure.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        model: 'DeepSeek-R1',
        messages: payloadMessages,
        stream: true,
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return new Response(
        JSON.stringify({ error: `خطا در برقراری ارتباط با مدل: ${errText}` }),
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
      JSON.stringify({ error: err.message || 'خطای سرور' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
