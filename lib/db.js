import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI || '';

let cached = global._mongoose ?? (global._mongoose = { conn:null, promise:null });

export async function connectDB() {
  if (cached.conn) return cached.conn;
  if (!MONGODB_URI) throw new Error('MONGODB_URI not set in .env.local');
  if (!cached.promise) {
    cached.promise = mongoose.connect(MONGODB_URI, { bufferCommands:false });
  }
  cached.conn = await cached.promise;
  return cached.conn;
}

const UserSchema = new mongoose.Schema({
  name:      { type:String, required:true },
  email:     { type:String, required:true, unique:true },
  password:  { type:String, required:true },
  role:      { type:String, enum:['government','company','public'], required:true },
  department: String,
  publicKey: { type:String, required:true },
  address:   { type:String, required:true },
  poaCredential: {
    reputationScore: { type:Number, default:50 },
    isVerified:      { type:Boolean, default:false },
    credentialHash:  String,
  },
}, { timestamps:true });

const TenderSchema = new mongoose.Schema({
  tenderId:    { type:String, required:true, unique:true },
  title:       { type:String, required:true },
  description: String,
  department:  String,
  workType:    String,
  maxFund:     { type:Number, required:true },
  deadline:    Date,
  status:      { type:String, enum:['OPEN','UNDER_REVIEW','AWARDED','CLOSED'], default:'OPEN' },
  issuedBy:    { type:mongoose.Schema.Types.ObjectId, ref:'User' },
  awardedTo:   { type:mongoose.Schema.Types.ObjectId, ref:'User' },
  blockchainTx: { txHash:String, signature:String, blockIndex:Number, timestamp:Number, algorithm:Object },
  encryptedDetails: { ciphertext:String, tag:String, nonce:String },
}, { timestamps:true });

const BidSchema = new mongoose.Schema({
  bidId:        { type:String, required:true, unique:true },
  tenderId:     { type:String, required:true },
  company:      { type:mongoose.Schema.Types.ObjectId, ref:'User' },
  bidAmount:    { type:Number, required:true },
  proposal:     String,
  deliveryDays: Number,
  status:       { type:String, enum:['SUBMITTED','SELECTED','REJECTED'], default:'SUBMITTED' },
  blockchainTx: { txHash:String, signature:String, algorithm:Object },
  poaSnapshot:  { reputationScore:Number, isVerified:Boolean, credentialHash:String },
}, { timestamps:true });

const WorkBucketSchema = new mongoose.Schema({
  bucketId:           { type:String, required:true, unique:true },
  tenderId:           { type:String, required:true },
  company:            { type:mongoose.Schema.Types.ObjectId, ref:'User' },
  workItems:          [{ task:String, cost:Number, duration:String }],
  totalFundsRequested: Number,
  status:             { type:String, enum:['PENDING','APPROVED','REJECTED'], default:'PENDING' },
  govResponse:        String,
  blockchainTx:       { txHash:String, signature:String, algorithm:Object },
}, { timestamps:true });

const BlockSchema = new mongoose.Schema({
  index:          { type:Number, required:true },
  transactions:   [mongoose.Schema.Types.Mixed],
  previousHash:   String,
  hash:           String,
  nonce:          Number,
  miningAttempts: Number,
  minedBy:        String,
  timestamp:      Number,
  algorithm:      Object,
}, { timestamps:true });

const EventLogSchema = new mongoose.Schema({
  type:      String,
  data:      mongoose.Schema.Types.Mixed,
  createdAt: { type:Date, default:Date.now, expires:120 },
});

export const User       = mongoose.models.User       || mongoose.model('User', UserSchema);
export const Tender     = mongoose.models.Tender     || mongoose.model('Tender', TenderSchema);
export const Bid        = mongoose.models.Bid        || mongoose.model('Bid', BidSchema);
export const WorkBucket = mongoose.models.WorkBucket || mongoose.model('WorkBucket', WorkBucketSchema);
export const Block      = mongoose.models.Block      || mongoose.model('Block', BlockSchema);
export const EventLog   = mongoose.models.EventLog   || mongoose.model('EventLog', EventLogSchema);
