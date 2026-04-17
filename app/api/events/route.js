import { connectDB, EventLog } from '../../../lib/db.js';

export async function GET(req) {
  try {
    await connectDB();
    const since  = parseInt(new URL(req.url).searchParams.get('since')||'0');
    const events = await EventLog.find({ createdAt:{ $gt:new Date(since) } }).sort({ createdAt:1 }).limit(20).lean();
    return Response.json({ events, serverTime:Date.now() });
  } catch(e) { return Response.json({ error:e.message },{status:500}); }
}
