const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema({
  fullname: String,
  email: { type: String, unique: true },
  phone: String,
  password: String,
  selectedCourse: String,
});

module.exports = mongoose.model('Student', studentSchema);
