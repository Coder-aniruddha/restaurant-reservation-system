import mongoose from 'mongoose';

const reservationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    phone: { type: String, required: true, trim: true, maxlength: 40 },
    guests: { type: Number, required: true, min: 1, max: 20 },
    date: { type: String, required: true },
    time: { type: String, required: true },
    table: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'confirmed', 'seated', 'completed', 'cancelled'], default: 'pending' },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

reservationSchema.index({ date: 1, time: 1 });

export default mongoose.model('Reservation', reservationSchema);
