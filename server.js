// ------------------------------
// Load environment variables
// ------------------------------
require('dotenv').config();

// ------------------------------
// Import dependencies
// ------------------------------
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const session = require('express-session');

// ------------------------------
// Import Models
// ------------------------------
const Student = require('./models/Student'); // ✅ Use your existing Student model
// const Course = require('./models/course'); // Optional: if needed later

// ------------------------------
// Initialize express app
// ------------------------------
const app = express();

// ------------------------------
// Middleware
// ------------------------------
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Configure session (to store logged-in user)
app.use(
  session({
    secret: 'mySecretKey',
    resave: false,
    saveUninitialized: true,
  })
);

// ------------------------------
// Set EJS as template engine
// ------------------------------
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ------------------------------
// MongoDB Connection
// ------------------------------
const mongoUri = process.env.MONGO_URI;
const dbName = process.env.DB_NAME || 'StudentAdmission';

if (!mongoUri) {
  console.error('❌ MONGO_URI not set. Put your Atlas connection string in .env as MONGO_URI.');
  process.exit(1);
}

// If the URI has no DB path, insert the DB name
let connectUri = mongoUri;
try {
  const url = new URL(mongoUri);
  if (!url.pathname || url.pathname === '/' || url.pathname === '') {
    url.pathname = `/${dbName}`;
    connectUri = url.toString();
    console.log('ℹ️ Adjusted MONGO_URI to include DB name:', dbName);
  }
} catch (e) {
  connectUri = mongoUri;
}

mongoose.set('strictQuery', false);

mongoose
  .connect(connectUri, { dbName })
  .then(() => {
    console.log(`✅ MongoDB connected to "${mongoose.connection.name}"`);

    // Start server only after DB connection is established
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('❌ MongoDB connection error:', err.message || err);

    if (/(bad auth|authentication failed)/i.test(err.message || '')) {
      console.error('  → Authentication failed. Check username/password and URL-encode special characters in the password.');
    }
    if (/ip address/i.test(err.message || '') || /not authorized on/i.test(err.message || '')) {
      console.error('  → Network access problem. Whitelist your IP in Atlas Network Access or allow 0.0.0.0/0 for testing.');
    }

    process.exit(1);
  });

// ------------------------------
// Routes
// ------------------------------

// Login page
app.get('/', (req, res) => {
  res.render('login');
});

// Registration page
app.get('/register', (req, res) => {
  res.render('register');
});

// Homepage
app.get('/home', (req, res) => {
  const studentName = req.session.fullname || 'Student';
  res.render('home', { studentName });
});

// Courses page
app.get('/courses', (req, res) => {
  res.render('courses');
});

// ------------------------------
// Authentication Routes
// ------------------------------

// Handle login
app.post('/login', async (req, res) => {
  const { email, password } = req.body;
  console.log('Login attempt:', { email });

  try {
    const student = await Student.findOne({ email, password });
    if (student) {
      req.session.email = student.email;
      req.session.fullname = student.fullname;
      console.log('✅ Login successful:', student.email);
      res.redirect('/home');
    } else {
      console.log('❌ Invalid credentials');
      res.send('<h3>Invalid email or password. <a href="/">Try again</a></h3>');
    }
  } catch (err) {
    console.error('Error during login:', err);
    res.status(500).send('Server error');
  }
});

// Handle registration
app.post('/register', async (req, res) => {
  const { fullname, email, phone, password, confirmPassword } = req.body;

  console.log('Register payload:', { fullname, email, phone });

  // ...existing validation...
  if (!fullname || !email || !password || !confirmPassword) {
    return res.status(400).send('Please fill all required fields.');
  }
  if (password !== confirmPassword) {
    return res.send('<h3>Passwords do not match. Try again. <a href="/register">Back</a></h3>');
  }

  try {
    const existingStudent = await Student.findOne({ email });
    if (existingStudent) {
      return res.send('<h3>Email already exists. <a href="/register">Back</a></h3>');
    }

    const newStudent = new Student({ fullname, email, phone, password });
    const saved = await newStudent.save();
    console.log('✅ Student registered (saved document):', { id: saved._id, email: saved.email });

    req.session.email = saved.email;
    req.session.fullname = saved.fullname;

    res.redirect('/home');
  } catch (err) {
    console.error('Error saving student:', err);
    res.status(500).send('Server error');
  }
});

// ------------------------------
// Save selected course to MongoDB
// ------------------------------
app.post('/save-course', async (req, res) => {
  const { courseName } = req.body;

  try {
    const userEmail = req.session?.email;
    if (!userEmail) {
      return res.status(401).send('User not logged in.');
    }

    // Use findOneAndUpdate to return the updated document
    const updated = await Student.findOneAndUpdate(
      { email: userEmail },
      { $set: { selectedCourse: courseName } },
      { new: true } // return the updated doc
    ).lean();

    if (updated) {
      console.log('✅ Course saved for user:', userEmail, 'course:', courseName, 'docId:', updated._id);
      res.send(`✅ Course saved: ${courseName}`);
    } else {
      console.warn('⚠️ User not found when saving course:', userEmail);
      res.status(404).send('User not found. Course not saved.');
    }
  } catch (error) {
    console.error('Error saving course:', error);
    res.status(500).send('Server error');
  }
});
