import mongoose from "mongoose";

const localHost = "127.0.0.1:27017";
export const localUri = `mongodb://${localHost}/sentinel`;

export function databaseUri(development, env = process.env) {
  const uri = env.MONGO_URI ?? env.MONGODB_URI ?? (development ? localUri : "");
  if (!/^mongodb(?:\+srv)?:\/\/[^/\s?#]+(?:[/?]|$)/.test(uri))
    throw Error(
      "Set MONGO_URI to a valid mongodb:// or mongodb+srv:// connection string.",
    );
  return uri;
}

export async function connectDatabase(uri) {
  const local = uri === localUri;
  const hasName = /^mongodb(?:\+srv)?:\/\/[^/]+\/[^/?]+/.test(uri);
  try {
    await mongoose.connect(uri, {
      ...(!hasName ? { dbName: "sentinel" } : {}),
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
    });
    await mongoose.connection.db.command({ ping: 1 });
    await Promise.all(
      Object.values(mongoose.models).map((model) => model.init()),
    );
  } catch (error) {
    await mongoose.disconnect();
    // Driver messages may embed credentials or connection options.
    const code = error.code ?? error.cause?.code ?? error.name;
    const reason =
      code === 18
        ? "MongoDB authentication failed. Check the database user, password and authSource."
        : code === 13
          ? "MongoDB denied database access. Check read/write and index privileges."
          : code === 11000
            ? "MongoDB could not create a unique index. Check for duplicate records."
            : error.name === "MongoParseError"
              ? "Invalid MongoDB connection string. Check MONGO_URI and URL-encode credentials."
              : local
                ? "Cannot initialize MongoDB at 127.0.0.1:27017/sentinel. Check Get-Service MongoDB and start the service."
                : "Cannot initialize MongoDB. Check MONGO_URI, DNS, network access, Atlas IP access list and database permissions.";
    throw Error(reason + " (" + code + ")");
  }
  console.log(
    local
      ? "Connected to local MongoDB at 127.0.0.1:27017/sentinel"
      : "Connected to configured MongoDB",
  );
}
