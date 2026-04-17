import { connectDB, WorkBucket, User, Tender } from '../../../../../lib/db.js';
import { authMiddleware } from '../../../../../lib/auth.js';
import { createTransaction } from '../../../../../lib/crypto.js';
import { addTransactionToChain } from '../../../../../lib/blockchain.js';
import { emitEvent } from '../../../../../lib/events.js';

export async function POST(req, { params }) {
  try {
    await connectDB();
    const claims = authMiddleware(req);
    if (!claims||claims.role!=='government') return Response.json({ error:'Unauthorized' },{status:403});
    const { bucketId } = params;
    const { decision, govResponse, privateKey } = await req.json();
    const bucket = await WorkBucket.findOne({ bucketId }).populate('company');
    if (!bucket) return Response.json({ error:'Work bucket not found' },{status:404});
    const gov    = await User.findById(claims.userId);
    const tender = await Tender.findOne({ tenderId:bucket.tenderId });
    const tx     = createTransaction(decision==='APPROVED'?'FUND_RELEASED':'FUND_REJECTED', gov.address, bucket.company.address, { bucketId, totalFundsRequested:bucket.totalFundsRequested, decision }, privateKey);
    const block  = await addTransactionToChain(tx, gov.address);
    bucket.status=decision; bucket.govResponse=govResponse||''; await bucket.save();
    await emitEvent(bucket.company._id.toString(),'FUND_DECISION',{ bucketId, tenderId:bucket.tenderId, tenderTitle:tender?.title, decision, govResponse, totalFundsRequested:bucket.totalFundsRequested, txHash:tx.txHash, blockIndex:block.index, message:decision==='APPROVED'?`Funds of ₹${bucket.totalFundsRequested?.toLocaleString('en-IN')} approved!`:`Fund request rejected. Reason: ${govResponse}` });
    await emitEvent(null,'FUND_DECISION_PUBLIC',{ tenderId:bucket.tenderId, decision, txHash:tx.txHash, blockIndex:block.index });
    return Response.json({ message:`Work bucket ${decision.toLowerCase()}`, blockchainRecord:{ txHash:tx.txHash, blockIndex:block.index, blockHash:block.hash } });
  } catch(e) { console.error(e); return Response.json({ error:e.message },{status:500}); }
}
