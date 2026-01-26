const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const crypto = require('crypto');
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// MongoDB Connection
const MONGO_URI = process.env.MONGO_URI;

mongoose.connect(MONGO_URI)
    .then(() => console.log('✅ Connected to MongoDB Atlas'))
    .catch((err) => {
        console.error('❌ MongoDB Connection Error:', err.message);
    });

// User Model
const UserSchema = new mongoose.Schema({
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    token: String,
    createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', UserSchema);

// Trip Model (Enhanced)
const TripSchema = new mongoose.Schema({
    userId: { type: String, required: true },
    start: String,
    end: String,
    distance: String,
    duration: String,
    fuelCost: String,
    fuelUsed: String,
    waypoints: [String],
    risks: [Object],
    date: { type: Date, default: Date.now },
    isPublic: { type: Boolean, default: false },
    name: { type: String, default: 'My Adventure' },
    review: {
        text: String,
        emoji: String,
        rating: Number,
        date: Date
    }
});

const Trip = mongoose.model('Trip', TripSchema);

// Auth Routes
app.post('/api/auth/register', async (req, res) => {
    try {
        const { email, password } = req.body;
        const token = crypto.randomBytes(32).toString('hex');
        const user = new User({ email, password, token });
        await user.save();
        res.status(201).json({ token, email });
    } catch (err) {
        res.status(400).json({ message: 'Email already exists' });
    }
});

app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email, password });
    if (user) {
        if (!user.token) {
            user.token = crypto.randomBytes(32).toString('hex');
            await user.save();
        }
        res.json({ token: user.token, email: user.email });
    } else {
        res.status(401).json({ message: 'Invalid credentials' });
    }
});

// Auth Middleware
const auth = async (req, res, next) => {
    const token = req.headers['authorization'];
    if (!token) return res.status(401).json({ message: 'Unauthorized' });
    const user = await User.findOne({ token });
    if (!user) return res.status(401).json({ message: 'Unauthorized' });
    req.user = user;
    next();
};

// Trip Routes
app.get('/api/trips', auth, async (req, res) => {
    try {
        const trips = await Trip.find({ userId: req.user._id }).sort({ date: -1 });
        res.json(trips);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.post('/api/trips', auth, async (req, res) => {
    const trip = new Trip({ ...req.body, userId: req.user._id });
    try {
        const newTrip = await trip.save();
        res.status(201).json(newTrip);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

app.patch('/api/trips/:id', auth, async (req, res) => {
    try {
        const trip = await Trip.findOneAndUpdate(
            { _id: req.params.id, userId: req.user._id },
            req.body,
            { new: true }
        );
        res.json(trip);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

app.delete('/api/trips/:id', auth, async (req, res) => {
    try {
        await Trip.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
        res.json({ message: 'Trip deleted' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.delete('/api/trips', auth, async (req, res) => {
    try {
        await Trip.deleteMany({ userId: req.user._id });
        res.json({ message: 'All trips cleared' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Shared Trip Route (Public)
app.get('/api/trips/share/:id', async (req, res) => {
    try {
        const trip = await Trip.findById(req.params.id);
        if (!trip || !trip.isPublic) {
            return res.status(404).json({ message: 'Trip not found or not shared' });
        }
        // Return only necessary data
        const sharedData = {
            start: trip.start,
            end: trip.end,
            distance: trip.distance,
            duration: trip.duration,
            fuelCost: trip.fuelCost,
            waypoints: trip.waypoints,
            name: trip.name,
            review: trip.review
        };
        res.json(sharedData);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
});
