import "dotenv/config";
import connectDB from "../config/db.js";
import { seedDatabase } from "../controllers/seedController.js";

process.env.ALLOW_SEED = "true";

await connectDB();

const res = {
  statusCode: 200,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    console.log(JSON.stringify(payload, null, 2));
    return this;
  },
};

await seedDatabase({}, res);
process.exit(res.statusCode >= 400 ? 1 : 0);
