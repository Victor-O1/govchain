import { connectDB, Block } from '../../../lib/db.js';
import { verifyChainIntegrity } from '../../../lib/blockchain.js';

export async function GET(req) {
  try {
    await connectDB();
    const verify = new URL(req.url).searchParams.get('verify')==='true';
    const blocks  = await Block.find().sort({ index:-1 }).limit(50).lean();
    const stats   = { totalBlocks:await Block.countDocuments(), latestBlock:blocks[0]?.index??0, latestHash:blocks[0]?.hash, difficulty:3, algorithm:{ hashing:'BLAKE3', signing:'Ed25519', keyScheme:'Curve25519', encryption:'ChaCha20-Poly1305', consensus:'Proof-of-Work' } };
    const integrityReport = verify ? await verifyChainIntegrity() : null;
    return Response.json({ blocks, stats, integrityReport });
  } catch(e) { return Response.json({ error:e.message },{status:500}); }
}
