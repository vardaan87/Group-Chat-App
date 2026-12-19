import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User from "../models/userModel.js";

const createToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET_KEY, { expiresIn: "1d" });
};

const signup = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    //Checking all details are entered
    if (!name || !email || !password) {
      return res.json({ success: false, message: "Some details are missing" });
    }

    //Checking user already exists or not
    const exists = await User.findOne({ where: { email } });

    if (exists) {
      return res.json({ success: false, message: "User already exists." });
    }

    //Hashing password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = await User.create({ name, email, password: hashedPassword });

    const token = createToken(user.id);

    res.json({ success: true, message: "User Registered", token });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ where: { email } });

    if (!user) {
      return res.json({ success: false, message: "User not registered" });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (isMatch) {
      const token = createToken(user.id);

      res.json({
        success: true,
        message: "User logged in successfully",
        token,
      });
    } else {
      res.json({ success: false, message: "Invalid credentials" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export { signup, login };
