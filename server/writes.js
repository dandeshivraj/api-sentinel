import mongoose from "mongoose";
import { fail } from "./auth.js";

// A local MongoDB service may run standalone. Replica sets and mongos
// can commit related writes together. Never retry a failed transaction outside it.
const capabilities = new WeakMap();
export async function writeGroup(work) {
  const db = mongoose.connection.db;
  if (!capabilities.has(db)) {
    capabilities.set(
      db,
      db
        .admin()
        .command({ hello: 1 })
        .then((info) => Boolean(info.setName || info.msg === "isdbgrid"))
        .catch((error) => {
          capabilities.delete(db);
          throw error;
        }),
    );
  }
  if (await capabilities.get(db)) return mongoose.connection.transaction(work);
  return work(null);
}

// Serialize short ownership checks with changes to the same account's inventory.
const modifying = new Set();
export async function inventory(owner, work) {
  const key = String(owner);
  if (modifying.has(key))
    fail(409, "Another inventory change is in progress. Retry shortly.");
  modifying.add(key);
  try {
    return await work();
  } finally {
    modifying.delete(key);
  }
}
