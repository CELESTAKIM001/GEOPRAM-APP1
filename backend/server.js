require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const { User, Item, Transaction } = require('./models');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.json());
app.use(cors());

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.error("DB Error:", err));

// Dynamic Socket Store mapped to User Emails
const connectedSockets = new Map();
io.on('connection', (socket) => {
  socket.on('register', (email) => {
    connectedSockets.set(email, socket.id);
  });
  socket.on('disconnect', () => {
    for (let [email, id] of connectedSockets.entries()) {
      if (id === socket.id) connectedSockets.delete(email);
    }
  });
});

const authenticate = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) return res.status(403).json({ error: 'Invalid Token' });
    req.user = decoded;
    next();
  });
};

const isAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  next();
};

const getMpesaToken = async (req, res, next) => {
  const auth = Buffer.from(`${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`).toString('base64');
  try {
    const response = await axios.get('https://safaricom.co.ke', {
      headers: { Authorization: `Basic ${auth}` }
    });
    req.mpesaToken = response.data.access_token;
    next();
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate Mpesa token' });
  }
};

app.post('/api/items', authenticate, isAdmin, async (req, res) => {
  try {
    const newItem = await Item.create(req.body);
    res.status(201).json(newItem);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/items', async (req, res) => {
  try {
    const items = await Item.find();
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/pay', authenticate, getMpesaToken, async (req, res) => {
  const { amount, phone } = req.body;
  const date = new Date();
  const timestamp = date.getFullYear() +
    ("0" + (date.getMonth() + 1)).slice(-2) +
    ("0" + date.getDate()).slice(-2) +
    ("0" + date.getHours()).slice(-2) +
    ("0" + date.getMinutes()).slice(-2) +
    ("0" + date.getSeconds()).slice(-2);

  const password = Buffer.from(`${process.env.MPESA_SHORTCODE}${process.env.MPESA_PASSKEY}${timestamp}`).toString('base64');

  try {
    const response = await axios.post(
      'https://safaricom.co.ke',
      {
        BusinessShortCode: process.env.MPESA_SHORTCODE,
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: amount,
        PartyA: phone,
        PartyB: process.env.MPESA_SHORTCODE,
        PhoneNumber: phone,
        CallBackURL: process.env.MPESA_CALLBACK_URL,
        AccountReference: "GeopramTech",
        TransactionDesc: "Payment"
      },
      { headers: { Authorization: `Bearer ${req.mpesaToken}` } }
    );

    await Transaction.create({
      MerchantRequestID: response.data.MerchantRequestID,
      CheckoutRequestID: response.data.CheckoutRequestID,
      Amount: amount,
      PhoneNumber: phone,
      UserEmail: req.user.email,
      Status: 'Pending'
    });

    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/callback', async (req, res) => {
  try {
    const { MerchantRequestID, CheckoutRequestID, ResultCode, ResultDesc, CallbackMetadata } = req.body.Body.stkCallback;
    let updateData = { ResultCode, ResultDesc, Status: ResultCode === 0 ? 'Success' : 'Failed' };

    if (ResultCode === 0 && CallbackMetadata) {
      const meta = CallbackMetadata.Item;
      updateData.Amount = meta.find(i => i.Name === 'Amount')?.Value;
      updateData.MpesaReceiptNumber = meta.find(i => i.Name === 'MpesaReceiptNumber')?.Value;
      updateData.TransactionDate = meta.find(i => i.Name === 'TransactionDate')?.Value;
    }

    const updatedTx = await Transaction.findOneAndUpdate({ CheckoutRequestID }, updateData, { new: true });
    
    if (updatedTx) {
      // Send real-time updates through Socket links
      const userSocketId = connectedSockets.get(updatedTx.UserEmail);
      if (userSocketId) io.to(userSocketId).emit('transactionUpdated', updatedTx);
      io.emit('adminTransactionUpdate', updatedTx); 
    }

    res.json({ ResultCode: 0, ResultDescription: "Success" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/transactions', authenticate, async (req, res) => {
  try {
    if (req.user.role === 'admin') {
      const transactions = await Transaction.find();
      return res.json(transactions);
    }
    const transactions = await Transaction.find({ UserEmail: req.user.email });
    res.json(transactions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Server live on port ${PORT}`));
