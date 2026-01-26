const mongoose = require('mongoose');
require('dotenv').config();
const uri = process.env.MONGO_URI;
console.log('Connecting to:', uri.replace(/:([^@]+)@/, ':****@'));
mongoose.connect(uri)
    .then(() => {
        console.log('✅ SUCCESS: Connected to MongoDB Atlas');
        process.exit(0);
    })
    .catch(err => {
        console.error('❌ FAILURE:', err.message);
        process.exit(1);
    });
