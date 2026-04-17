import { connectDB, Bid, Tender, User } from '../../../../../lib/db.js';
import { authMiddleware } from '../../../../../lib/auth.js';
import { createTransaction } from '../../../../../lib/crypto.js';
import { addTransactionToChain } from '../../../../../lib/blockchain.js';
import { emitEvent } from '../../../../../lib/events.js';

export async function POST(req, { params }) {
  try {
    await connectDB();
    const claims = authMiddleware(req);
    if (!claims||claims.role!=='government') return Response.json({ error:'Unauthorized' },{status:403});
    const { bidId } = params;
    const { privateKey } = await req.json();
    const bid    = await Bid.findOne({ bidId }).populate('company');
    if (!bid) return Response.json({ error:'Bid not found' },{status:404});
    const tender = await Tender.findOne({ tenderId:bid.tenderId });
    const gov    = await User.findById(claims.userId);
    const tx     = createTransaction('CONTRACT_AWARD', gov.address, bid.company.address, { tenderId:bid.tenderId, bidId, awardedAmount:bid.bidAmount }, privateKey);
    const block  = await addTransactionToChain(tx, gov.address);
    bid.status==='SELECTED'; bid.status='SELECTED'; tender.status='AWARDED'; tender.awardedTo=bid.company._id;
    await bid.save(); await tender.save();
    await Bid.updateMany({ tenderId:bid.tenderId, bidId:{ $ne:bidId } },{ status:'REJECTED' });
    await emitEvent(bid.company._id.toString(),'CONTRACT_AWARDED',{ tenderId:bid.tenderId, tenderTitle:tender.title, yourBid:bid.bidAmount, txHash:tx.txHash, message:'Your bid has been selected!' });
    await emitEvent('company','BID_STATUS_UPDATE',{ tenderId:bid.tenderId, status:'AWARDED' });
    await emitEvent(null,'TENDER_AWARDED',{ tenderId:bid.tenderId, tenderTitle:tender.title, awardedTo:bid.company.name, amount:bid.bidAmount, txHash:tx.txHash, blockIndex:block.index });
    return Response.json({ message:'Contract awarded', blockchainRecord:{ txHash:tx.txHash, signature:tx.signature, blockIndex:block.index, blockHash:block.hash } });
  } catch(e) { console.error(e); return Response.json({ error:e.message },{status:500}); }
}
