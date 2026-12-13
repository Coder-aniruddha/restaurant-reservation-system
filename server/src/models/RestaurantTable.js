import mongoose from 'mongoose';

const tableSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, trim: true },
    seats: { type: Number, required: true, min: 1, max: 20 },
    section: { type: String, required: true, trim: true },
    status: { type: String, enum: ['available', 'occupied', 'reserved'], default: 'available' },
  },
  { timestamps: true }
);

export default mongoose.model('RestaurantTable', tableSchema);
