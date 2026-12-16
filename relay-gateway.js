/* Xid Relay SMS and voice gateway (optional, for later).
   A Cloudflare Worker that turns an Xid escalation into an SMS or a voice call through Twilio.
   The Xid page never holds Twilio credentials: they live only in this Worker's secrets.

   Deploy:
     1. npm create cloudflare@latest xid-gateway   (choose "Hello World" Worker), replace src/index.js with this file
     2. npx wrangler secret put TWILIO_SID
        npx wrangler secret put TWILIO_TOKEN
        npx wrangler secret put TWILIO_FROM        (your Twilio number, e.g. +15550001111)
        npx wrangler secret put ALLOWED_TO         (the CEO's number; the gateway sends to no other)
        npx wrangler secret put ALLOWED_ORIGIN     (e.g. https://derrickmirindi.github.io)
     3. npx wrangler deploy, then paste the Worker URL into "SMS and call gateway URL" in Xid.

   Request (JSON, from Xid): { to, channel: "sms" | "call", title, text, seq, hash } */
export default {
  async fetch(request, env) {
    const cors = { "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type" };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST" || request.headers.get("Origin") !== env.ALLOWED_ORIGIN) return new Response("Forbidden", { status: 403, headers: cors });
    let body;
    try { body = await request.json(); } catch { return new Response("Bad JSON", { status: 400, headers: cors }); }
    if (body.to !== env.ALLOWED_TO) return new Response("Recipient not allowed", { status: 403, headers: cors });
    const text = `${body.title}\n${body.text}`.slice(0, 600);
    const params = new URLSearchParams({ To: env.ALLOWED_TO, From: env.TWILIO_FROM });
    let endpoint = "Messages.json";
    if (body.channel === "call") {
      endpoint = "Calls.json";
      const say = text.replace(/[<>&]/g, " ");
      params.set("Twiml", `<Response><Say>${say}</Say><Pause length="1"/><Say>${say}</Say></Response>`);
    } else {
      params.set("Body", text);
    }
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_SID}/${endpoint}`, {
      method: "POST",
      headers: { Authorization: "Basic " + btoa(`${env.TWILIO_SID}:${env.TWILIO_TOKEN}`), "Content-Type": "application/x-www-form-urlencoded" },
      body: params,
    });
    return new Response(r.ok ? "sent" : `twilio error ${r.status}`, { status: r.ok ? 200 : 502, headers: cors });
  },
};
