import { connectDB, User } from '../../../../lib/db.js';
import { signToken } from '../../../../lib/auth.js';
import bcrypt from 'bcryptjs';

export async function POST(req) {
  try {
    await connectDB();
    const { email, password } = await req.json();
    const user = await User.findOne({ email });
    if (!user || !await bcrypt.compare(password, user.password))
      return Response.json({ error:'Invalid credentials' },{status:401});
    const token = signToken({ userId:user._id.toString(), role:user.role, publicKey:user.publicKey });
    return Response.json({ token, user:{id:user._id,name:user.name,email:user.email,role:user.role,department:user.department,publicKey:user.publicKey,address:user.address,poaCredential:user.poaCredential} });
  } catch(e) { return Response.json({ error:e.message },{status:500}); }
}
