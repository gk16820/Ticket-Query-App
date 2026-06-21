import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDB } from '../config/db';
import { User } from '../models/User.model';
import { Team } from '../models/Team.model';
import { Ticket } from '../models/Ticket.model';
import { Message } from '../models/Message.model';
import { Notification } from '../models/Notification.model';
import { Counter } from '../models/Counter.model';

const seed = async () => {
  await connectDB();

  console.log('🌱 Seeding database...');

  // Clear existing data
  await Promise.all([
    User.deleteMany({}),
    Team.deleteMany({}),
    Ticket.deleteMany({}),
    Message.deleteMany({}),
    Notification.deleteMany({}),
    Counter.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash('password123', 12);

  // Create teams first
  const teams = await Team.insertMany([
    { name: 'Onboarding Team', slug: 'onboarding', description: 'Helps new customers get started' },
    { name: 'Technical Support ( Coordination / Mentor )', slug: 'technical-support', description: 'Handles technical issues and bugs' },
    { name: 'Escalation Team', slug: 'escalation', description: 'Handles critical and escalated tickets' },
    { name: 'Refunds', slug: 'refunds', description: 'Processes refunds and billing disputes' },
  ]);

  // Create admin
  const admin = await User.create({
    name: 'Admin User',
    email: 'gokul@hclguvi.com',
    passwordHash, 
    role: 'admin',
    isActive: true,
  });

  // Create managers (one per team)
  const managers = await User.insertMany([
    { name: 'Onboarding Manager', email: 'onboarding.manager@support.com', passwordHash, role: 'manager', teamId: teams[0]._id, isActive: true },
    { name: 'Tech Manager', email: 'manager@gmail.com', passwordHash, role: 'manager', teamId: teams[1]._id, isActive: true },
    { name: 'Escalation Manager', email: 'esc.manager@support.com', passwordHash, role: 'manager', teamId: teams[2]._id, isActive: true },
    { name: 'Refunds Manager', email: 'refunds.manager@support.com', passwordHash, role: 'manager', teamId: teams[3]._id, isActive: true },
  ]);

  // Update teams with manager IDs
  for (let i = 0; i < teams.length; i++) {
    await Team.findByIdAndUpdate(teams[i]._id, { managerId: managers[i]._id });
  }

  // Create agents
  const agents = await User.insertMany([
    { name: 'Alice Chen', email: 'agent1@gmail.com', passwordHash, role: 'agent', teamId: teams[0]._id, isActive: true },
    { name: 'Bob Kumar', email: 'agent2@gmail.com', passwordHash, role: 'agent', teamId: teams[1]._id, isActive: true },
    { name: 'Carol Smith', email: 'agent3@gmail.com', passwordHash, role: 'agent', teamId: teams[1]._id, isActive: true },
    { name: 'Eva Wilson', email: 'eva@support.com', passwordHash, role: 'agent', teamId: teams[2]._id, isActive: true },
    { name: 'Frank Patel', email: 'frank@support.com', passwordHash, role: 'agent', teamId: teams[3]._id, isActive: true },
  ]);

  // Add agents to teams
  await Team.findByIdAndUpdate(teams[0]._id, { $push: { agents: agents[0]._id } });
  await Team.findByIdAndUpdate(teams[1]._id, { $push: { agents: { $each: [agents[1]._id, agents[2]._id] } } });
  await Team.findByIdAndUpdate(teams[2]._id, { $push: { agents: agents[3]._id } });
  await Team.findByIdAndUpdate(teams[3]._id, { $push: { agents: agents[4]._id } });

  // Create customers
  const customers = await User.insertMany([
    { name: 'John Doe', email: 'john@example.com', passwordHash, role: 'customer', isActive: true },
    { name: 'Jane Smith', email: 'jane@example.com', passwordHash, role: 'customer', isActive: true },
    { name: 'Mike Johnson', email: 'mike@example.com', passwordHash, role: 'customer', isActive: true },
    { name: 'Sara Connor', email: 'sara@example.com', passwordHash, role: 'customer', isActive: true },
  ]);

  // Create tickets
  const ticketData: any[] = [];

  const tickets: any[] = [];

  // Seed messages
  // Removed seeded messages since there are no tickets

  // Seed notifications
  await Notification.insertMany([
  ]);

  console.log('\n✅ Seed complete!\n');
  console.log('📋 Demo Credentials (password: password123)');
  console.log('─────────────────────────────────────────────');
  console.log('🔴 Admin:    gokul@hclguvi.com');
  console.log('🟠 Manager:  manager@gmail.com');
  console.log('🟡 Agent:    agent1@gmail.com');
  console.log('🟢 Customer: john@example.com');
  console.log('─────────────────────────────────────────────\n');

  await mongoose.disconnect();
};

seed().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
