import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, 'backend/.env') });

const UserSchema = new mongoose.Schema({
  name: String,
  email: String
});

const TicketSchema = new mongoose.Schema({
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
});

const User = mongoose.models.User || mongoose.model('User', UserSchema);
const Ticket = mongoose.models.Ticket || mongoose.model('Ticket', TicketSchema);

async function run() {
  try {
    await mongoose.connect('mongodb://localhost:27017/support_desk');
    console.log('Connected to DB');

    // Find "test - the customer" (assuming name is "test" or email has test)
    const testUser = await User.findOne({ 
      $or: [
        { name: { $regex: /test/i } },
        { email: { $regex: /test/i } }
      ]
    });

    if (!testUser) {
      console.log('Test user not found');
    } else {
      console.log('Found test user:', testUser.name, testUser._id);
      const res = await Ticket.deleteMany({ customerId: { $ne: testUser._id } });
      console.log('Deleted tickets not created by test user:', res.deletedCount);
    }
  } catch (err) {
    console.error(err);
  } finally {
    await mongoose.disconnect();
  }
}

run();
