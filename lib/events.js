import { connectDB, EventLog } from './db.js';

export async function emitEvent(room, event, data) {
  if (global._io) {
    if (room) global._io.to(room).emit(event, data);
    else      global._io.emit(event, data);
  }
  try {
    await connectDB();
    await EventLog.create({ type:event, data:{ ...data, _room:room } });
  } catch {}
}
