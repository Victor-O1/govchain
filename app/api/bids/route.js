import { connectDB, Bid, Tender, User } from '../../../lib/db.js';
import { authMiddleware } from '../../../lib/auth.js';
import { createTransaction, verifyTransaction } from '../../../lib/crypto.js';
import { addTransactionToChain } from '../../../lib/blockchain.js';
import { emitEvent } from '../../../lib/events.js';
import { v4 as uuid } from 'uuid';

export async function GET(req) {
  try {
    await connectDB();
    const { searchParams } = new URL(req.url);
    const tenderId = searchParams.get('tenderId');
    const sortBy   = searchParams.get('sortBy') || 'bidAmount';
    const order    = searchParams.get('order')==='desc' ? -1 : 1;
    const claims   = authMiddleware(req);
    let query = tenderId ? { tenderId } : {};
    if (claims?.role==='company') query.company = claims.userId;
    const bids = await Bid.find(query)
      .populate('company','name publicKey address poaCredential')
      .sort({ [sortBy==='reputationScore'?'poaSnapshot.reputationScore':'bidAmount']: order });
    if (!claims||claims.role==='public') {
      return Response.json({ bids: bids.map(b=>({ bidId:b.bidId, tenderId:b.tenderId, bidAmount:b.bidAmount, deliveryDays:b.deliveryDays, status:b.status, poaSnapshot:b.poaSnapshot, blockchainTx:b.blockchainTx, companyName:b.company?.name, companyAddress:b.company?.address, createdAt:b.createdAt })) });
    }
    return Response.json({ bids });
  } catch(e) { return Response.json({ error:e.message },{status:500}); }
}

export async function POST(req) {
  try {
    await connectDB();
    const claims = authMiddleware(req);
    if (!claims||claims.role!=='company') return Response.json({ error:'Company role required' },{status:403});
    const { tenderId, bidAmount, proposal, deliveryDays, privateKey } = await req.json();
    const company = await User.findById(claims.userId);
    const tender  = await Tender.findOne({ tenderId });
    if (!tender) return Response.json({ error:'Tender not found' },{status:404});
    if (tender.status!=='OPEN') return Response.json({ error:'Tender is not open' },{status:400});
    if (bidAmount>tender.maxFund) return Response.json({ error:'Bid exceeds max fund' },{status:400});
    const existing = await Bid.findOne({ tenderId, company:company._id });
    if (existing) return Response.json({ error:'You have already bid on this tender' },{status:400});
    const bidId = `BID-${uuid().slice(0,8).toUpperCase()}`;
    const tx = createTransaction('BID_SUBMISSION', company.address, tenderId, { bidId, bidAmount, deliveryDays }, privateKey);
    const verification = verifyTransaction(tx, company.publicKey);
    if (!verification.valid) return Response.json({ error:`Verification failed: ${verification.reason}` },{status:400});
    const block = await addTransactionToChain(tx, company.address);
    const freshCo = await User.findById(claims.userId);
    const bid = await Bid.create({ bidId, tenderId, company:company._id, bidAmount, proposal, deliveryDays, blockchainTx:{ txHash:tx.txHash, signature:tx.signature, algorithm:tx.algorithm }, poaSnapshot:{ reputationScore:freshCo.poaCredential?.reputationScore??50, isVerified:freshCo.poaCredential?.isVerified??false, credentialHash:freshCo.poaCredential?.credentialHash??null } });
    await emitEvent('government','BID_SUBMITTED',{ bidId, tenderId, bidAmount, companyName:company.name, companyAddress:company.address, reputationScore:freshCo.poaCredential?.reputationScore, txHash:tx.txHash, blockIndex:block.index });
    return Response.json({ bid:await bid.populate('company','name publicKey address poaCredential'), blockchainRecord:{ txHash:tx.txHash, signature:tx.signature, blockIndex:block.index, blockHash:block.hash, algorithm:tx.algorithm, powAttempts:block.miningAttempts, verificationResult:verification } },{status:201});
  } catch(e) { console.error(e); return Response.json({ error:e.message },{status:500}); }
}
