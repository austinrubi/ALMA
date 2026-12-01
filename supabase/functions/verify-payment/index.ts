import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const STRIPE_SECRET_KEY = Deno.env.get('STRIPE_SECRET_KEY') || '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') || '';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey',
};

export default {
  async fetch(req: Request) {
    if (req.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    try {
      // Validate auth token
      const authHeader = req.headers.get('Authorization') || '';
      const token = authHeader.replace('Bearer ', '');
      if (!token) {
        return Response.json({ error: 'Not authenticated' }, { status: 401, headers: corsHeaders });
      }

      const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: `Bearer ${token}` } },
      });
      const { data: { user }, error: userError } = await userClient.auth.getUser();
      if (userError || !user) {
        return Response.json({ error: 'Invalid session' }, { status: 401, headers: corsHeaders });
      }

      const userId = user.id;

      if (!STRIPE_SECRET_KEY) {
        return Response.json({ error: 'Stripe not configured' }, { status: 500, headers: corsHeaders });
      }

      // Check Stripe for completed checkout sessions matching this user
      // Use metadata filter to find the right session efficiently
      const stripeRes = await fetch(
        `https://api.stripe.com/v1/checkout/sessions?limit=100`,
        { headers: { 'Authorization': `Bearer ${STRIPE_SECRET_KEY}` } }
      );
      const sessions = await stripeRes.json();

      const paid = sessions.data?.find(
        (s: any) => s.metadata?.user_id === userId && s.payment_status === 'paid'
      );

      if (!paid) {
        return Response.json({ paid: false }, { headers: corsHeaders });
      }

      // Mark dues as paid in profiles
      const updateRes = await fetch(
        `${SUPABASE_URL}/rest/v1/profiles?id=eq.${userId}`,
        {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            'apikey': SUPABASE_SERVICE_ROLE_KEY,
            'Content-Type': 'application/json',
            'Prefer': 'return=minimal',
          },
          body: JSON.stringify({ dues_paid: true }),
        }
      );
      if (!updateRes.ok) {
        console.error('Failed to update dues_paid:', await updateRes.text());
      }

      // Send welcome email via Resend
      const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
      const customerEmail = paid.customer_details?.email || paid.customer_email;
      if (RESEND_API_KEY && customerEmail) {
        try {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${RESEND_API_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: 'ALMA Mahjong <info@almamahj.com>',
              to: [customerEmail],
              subject: 'Thank You for Registering! Welcome to ALMA Mahjong!',
              html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f7f5;font-family:Georgia,'Times New Roman',serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;">
  <tr><td style="padding:30px 30px 10px;text-align:center;">
    <img src="https://scqpsifwmtkxooubhyiy.supabase.co/storage/v1/object/public/assets/alma-logo.png" width="100" alt="ALMA" style="border-radius:999px;">
  </td></tr>
  <tr><td style="padding:10px 30px;text-align:center;">
    <h1 style="font-family:Georgia,serif;font-size:28px;color:#0F2230;margin:0;">Thank You for Registering!</h1>
    <p style="font-family:Georgia,serif;font-size:20px;color:#1B5E6B;font-style:italic;margin:8px 0 0;">Welcome to ALMA Mahjong!</p>
    <p style="font-size:15px;color:#4a5c65;line-height:1.6;margin-top:12px;">We are thrilled to have you join us for our inaugural 2027 season.</p>
  </td></tr>
  <tr><td style="padding:0 30px;"><hr style="border:none;border-top:2px solid #1B5E6B;margin:16px 0;">
    <p style="font-family:'Trebuchet MS',sans-serif;font-size:13px;letter-spacing:3px;color:#1B5E6B;text-transform:uppercase;text-align:center;margin:0 0 16px;">A Few Important Reminders</p>
  </td></tr>
  <tr><td style="padding:0 30px 8px;"><table width="100%" cellpadding="0" cellspacing="0"><tr>
    <td width="4" style="background:#1B5E6B;"></td>
    <td style="padding:12px 16px;">
      <p style="font-family:'Trebuchet MS',sans-serif;font-size:14px;font-weight:bold;color:#0F2230;margin:0;">SEASON KICKOFF</p>
      <p style="font-size:14px;color:#4a5c65;line-height:1.5;margin:4px 0 0;">The week of January 25, 2027, with seven weeks of regular-season play followed by a playoff week.</p>
    </td></tr></table>
  </td></tr>
  <tr><td style="padding:0 30px 8px;"><table width="100%" cellpadding="0" cellspacing="0"><tr>
    <td width="4" style="background:#1B5E6B;"></td>
    <td style="padding:12px 16px;">
      <p style="font-family:'Trebuchet MS',sans-serif;font-size:14px;font-weight:bold;color:#0F2230;margin:0;">AVAILABILITY</p>
      <p style="font-size:14px;color:#4a5c65;line-height:1.5;margin:4px 0 0;"><strong style="color:#1B5E6B;">Scheduling will open January 8th.</strong> Please enter your availability in the ALMA app as soon as possible.</p>
    </td></tr></table>
  </td></tr>
  <tr><td style="padding:0 30px 8px;"><table width="100%" cellpadding="0" cellspacing="0"><tr>
    <td width="4" style="background:#1B5E6B;"></td>
    <td style="padding:12px 16px;">
      <p style="font-family:'Trebuchet MS',sans-serif;font-size:14px;font-weight:bold;color:#0F2230;margin:0;">ALMA GUIDEBOOK</p>
      <p style="font-size:14px;color:#4a5c65;line-height:1.5;margin:4px 0 0;">Please review the guidebook located in the ALMA app to familiarize yourself with league rules and match format.</p>
    </td></tr></table>
  </td></tr>
  <tr><td style="padding:16px 30px;text-align:center;"><hr style="border:none;border-top:1px solid #ccc;margin:0 0 16px;">
    <p style="font-size:14px;color:#4a5c65;line-height:1.6;">We look forward to a season filled with friendly competition, new friendships and a shared love of mahjong. We can't wait to see you at the tables!</p>
  </td></tr>
  <tr><td style="padding:12px 30px 8px;text-align:center;">
    <div style="background:#E8F0EC;border-radius:999px;display:inline-block;padding:12px 32px;">
      <span style="font-family:'Trebuchet MS',sans-serif;font-size:16px;letter-spacing:4px;color:#1B5E6B;font-weight:bold;">TEAM UP. MAHJ ON.</span>
    </div>
  </td></tr>
  <tr><td style="padding:16px 30px 30px;text-align:center;">
    <p style="font-style:italic;font-weight:bold;font-size:16px;color:#0F2230;margin:0;">The ALMA Mahjong Team</p>
    <a href="https://www.almamahj.com" style="color:#1B5E6B;font-size:14px;">www.almamahj.com</a>
  </td></tr>
</table>
</body>
</html>`,
            }),
          });
        } catch (emailErr) {
          console.error('Welcome email failed:', emailErr);
        }
      }

      return Response.json({ paid: true }, { headers: corsHeaders });
    } catch (err) {
      return Response.json({ error: err.message }, { status: 500, headers: corsHeaders });
    }
  },
};
