import { connectDB, Tender, User } from '../../../lib/db.js';
import { authMiddleware } from '../../../lib/auth.js';
import { createTransaction, encryptData, decryptData, blake3Hash } from '../../../lib/crypto.js';
import { addTransactionToChain, initChain } from '../../../lib/blockchain.js';
import { emitEvent } from '../../../lib/events.js';
import { v4 as uuid } from 'uuid';

export async function GET(req) {
  try {
    await connectDB();
    const claims = authMiddleware(req);
    const tenders = await Tender.find()
      .populate('issuedBy','name department publicKey address')
      .populate('awardedTo','name publicKey address')
      .sort({ createdAt:-1 });
    const result = tenders.map(t => {
      const o = t.toObject();
      if (claims?.role==='government' && t.encryptedDetails?.ciphertext && t.issuedBy?.publicKey) {
        try {
          const key = blake3Hash(t.issuedBy.publicKey).slice(0,64);
          o.decryptedDetails = decryptData(t.encryptedDetails.ciphertext, t.encryptedDetails.tag, t.encryptedDetails.nonce, key) ?? '[Decryption failed]';
        } catch { o.decryptedDetails = '[Decryption error]'; }
      }
      return o;
    });
    return Response.json({ tenders:result });
  } catch(e) { return Response.json({ error:e.message },{status:500}); }
}

export async function POST(req) {
  try {
    await connectDB();
    await initChain();
    const claims = authMiddleware(req);
    if (!claims||claims.role!=='government') return Response.json({ error:'Government role required' },{status:403});
    const { title, description, department, workType, maxFund, deadline, privateKey, sensitiveDetails } = await req.json();
    const gov = await User.findById(claims.userId);
    const tenderId = `TND-${uuid().slice(0,8).toUpperCase()}`;
    const tx = createTransaction('TENDER_ALLOCATION', gov.address, 'PUBLIC_LEDGER', { tenderId, title, department, maxFund }, privateKey);
    const encKey = blake3Hash(gov.publicKey).slice(0,64);
    const encryptedDetails = sensitiveDetails ? encryptData(sensitiveDetails, encKey) : null;
    const block = await addTransactionToChain(tx, gov.address);
    const tender = await Tender.create({ tenderId, title, description, department, workType, maxFund, deadline:deadline?new Date(deadline):null, issuedBy:gov._id, blockchainTx:{ txHash:tx.txHash, signature:tx.signature, blockIndex:block.index, timestamp:tx.timestamp, algorithm:tx.algorithm }, encryptedDetails });
    await emitEvent(null,'TENDER_PUBLISHED',{ tenderId, title, department, maxFund, txHash:tx.txHash, blockIndex:block.index, issuedBy:gov.name });
    return Response.json({ tender:await tender.populate('issuedBy','name department publicKey address'), blockchainRecord:{ txHash:tx.txHash, signature:tx.signature, blockIndex:block.index, blockHash:block.hash, algorithm:tx.algorithm, powAttempts:block.miningAttempts } },{status:201});
  } catch(e) { console.error(e); return Response.json({ error:e.message },{status:500}); }
}
