const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' }
});

const ItemSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String },
  price: { type: Number, required: true },
  type: { type: String, enum: ['service', 'product', 'event'], required: true },
  createdAt: { type: Date, default: Date.now }
});

const TransactionSchema = new mongoose.Schema({
  MerchantRequestID: String,
  CheckoutRequestID: String,
  ResultCode: Number,
  ResultDesc: String,
  Amount: Number,
  MpesaReceiptNumber: String,
  PhoneNumber: String,
  TransactionDate: Date,
  Status: { type: String, enum: ['Pending', 'Success', 'Failed'], default: 'Pending' },
  UserEmail: String
});

module.exports = {
  User: mongoose.model('User', UserSchema),
  Item: mongoose.model('Item', ItemSchema),
  Transaction: mongoose.model('Transaction', TransactionSchema)
};
