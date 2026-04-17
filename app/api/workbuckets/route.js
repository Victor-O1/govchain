import { connectDB, WorkBucket, Tender, User } from '../../../lib/db.js';
import { authMiddleware } from '../../../lib/auth.js';
import { createTransaction } from '../../../lib/crypto.js';
import { addTransactionToChain } from '../../../lib/blockchain.js';
import { emitEvent } from '../../../lib/events.js';
import { v4 as uuid } from 'uuid';

export async function GET(req) {
  try {
    await connectDB();
    const { searchParams } = new URL(req.url);
    const tenderId = searchParams.get('tenderId');
    const claims   = authMiddleware(req);
    let query = tenderId ? { tenderId } : {};
    if (claims?.role==='company') query.company = claims.userId;
    const buckets = await WorkBucket.find(query).populate('company','name publicKey address').sort({ createdAt:-1 });
    return Response.json({ buckets });
  } catch(e) { return Response.json({ error:e.message },{status:500}); }
}

export async function POST(req) {
  try {
    await connectDB();
    const claims = authMiddleware(req);
    if (!claims||claims.role!=='company') return Response.json({ error:'Company role required' },{status:403});
    const { tenderId, workItems, privateKey } = await req.json();
    const company = await User.findById(claims.userId);
    const tender  = await Tender.findOne({ tenderId });
    if (!tender) return Response.json({ error:'Tender not found' },{status:404});
    if (tender.awardedTo?.toString()!==company._id.toString()) return Response.json({ error:'Only awarded company can create work bucket' },{status:403});
    const bucketId = `WB-${uuid().slice(0,8).toUpperCase()}`;
    const totalFundsRequested = workItems.reduce((s,i)=>s+(parseFloat(i.cost)||0),0);
    const tx = createTransaction('WORK_BUCKET_CREATED', company.address, tenderId, { bucketId, totalFundsRequested, itemCount:workItems.length }, privateKey);
    const block = await addTransactionToChain(tx, company.address);
    const bucket = await WorkBucket.create({ bucketId, tenderId, company:company._id, workItems, totalFundsRequested, blockchainTx:{ txHash:tx.txHash, signature:tx.signature, algorithm:tx.algorithm } });
    await emitEvent('government','WORK_BUCKET_CREATED',{ bucketId, tenderId, tenderTitle:tender.title, companyName:company.name, totalFundsRequested, txHash:tx.txHash, blockIndex:block.index });
    return Response.json({ bucket:await bucket.populate('company','name publicKey address'), blockchainRecord:{ txHash:tx.txHash, blockIndex:block.index, blockHash:block.hash } },{status:201});
  } catch(e) { console.error(e); return Response.json({ error:e.message },{status:500}); }
}
