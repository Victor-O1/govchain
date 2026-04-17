import { connectDB, User } from '../../../../lib/db.js';
import { generateKeyPair } from '../../../../lib/crypto.js';
import { signToken } from '../../../../lib/auth.js';
import bcrypt from 'bcryptjs';

export async function POST(req) {
  try {
    await connectDB();
    const { name, email, password, role, department } = await req.json();
    if (!name||!email||!password||!role) return Response.json({ error:'Missing fields' },{status:400});
    if (await User.findOne({ email })) return Response.json({ error:'Email already registered' },{status:409});
    const { privateKey, publicKey, address } = generateKeyPair();
    const user = await User.create({
      name, email, password: await bcrypt.hash(password,10), role, department,
      publicKey, address,
      poaCredential: role==='company' ? { reputationScore:50+Math.floor(Math.random()*30) } : undefined,
    });
    const token = signToken({ userId:user._id.toString(), role:user.role, publicKey:user.publicKey });
    return Response.json({ token, user:{id:user._id,name,email,role,department,publicKey,address,poaCredential:user.poaCredential}, privateKey });
  } catch(e) { return Response.json({ error:e.message },{status:500}); }
}
