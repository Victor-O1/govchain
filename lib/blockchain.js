import { connectDB, Block } from './db.js';
import { createBlock, createGenesisBlock, verifyPoW, blake3Hash } from './crypto.js';

export async function getLatestBlock() {
  await connectDB();
  return Block.findOne().sort({ index:-1 }).lean();
}

export async function addTransactionToChain(transaction, minedBy = 'system') {
  await connectDB();
  const latest  = await getLatestBlock();
  const index   = (latest?.index ?? -1) + 1;
  const prevHash = latest?.hash ?? '0'.repeat(64);
  if (index === 0) { /* genesis already created */ }
  const block = createBlock(index, [transaction], prevHash, minedBy);
  await Block.create(block);
  if (global._io) global._io.emit('BLOCK_MINED', { blockIndex:block.index, hash:block.hash, txType:transaction.type, timestamp:block.timestamp });
  // also write to EventLog for Vercel polling
  try {
    const { EventLog } = await import('./db.js');
    await EventLog.create({ type:'BLOCK_MINED', data:{ blockIndex:block.index, hash:block.hash, txType:transaction.type } });
  } catch {}
  return block;
}

export async function initChain() {
  await connectDB();
  const count = await Block.countDocuments();
  if (count === 0) {
    const genesis = createGenesisBlock();
    await Block.create(genesis);
  }
}

export async function verifyChainIntegrity() {
  await connectDB();
  const chain = await Block.find().sort({ index:1 }).lean();
  const results = [];
  for (let i = 1; i < chain.length; i++) {
    const b = chain[i], p = chain[i-1];
    const powValid  = verifyPoW({ index:b.index, transactions:b.transactions, previousHash:b.previousHash, timestamp:b.timestamp, minedBy:b.minedBy }, b.nonce, b.hash, 3);
    const linkValid = b.previousHash === p.hash;
    results.push({ blockIndex:b.index, hash:b.hash, powValid, linkValid, tampered:!powValid||!linkValid });
  }
  return { chainLength:chain.length, results, allValid:results.every(r=>!r.tampered) };
}
