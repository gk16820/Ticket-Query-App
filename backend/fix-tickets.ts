import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

async function run() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/ticketing');
    const db = mongoose.connection.db;
    const tickets = await db.collection('tickets').find({ ticketNumber: { $exists: false } }).toArray();
    let c = await db.collection('counters').findOneAndUpdate(
      { _id: 'tickets' },
      { $inc: { seq: tickets.length } },
      { upsert: true, returnDocument: 'before' }
    );
    let start = c && c.seq ? c.seq : 0;
    
    for (let t of tickets) {
      start++;
      await db.collection('tickets').updateOne(
        { _id: t._id },
        { $set: { ticketNumber: 'T' + start.toString().padStart(4, '0') } }
      );
    }
    console.log('Updated', tickets.length, 'tickets');
  } catch (err) {
    console.error(err);
  } finally {
    await mongoose.disconnect();
  }
}

run();
