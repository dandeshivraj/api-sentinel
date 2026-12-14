import { expect, test } from "vitest";
import { databaseUri, localUri } from "../server/database.js";

test("local default is development only", () => {
  expect(databaseUri(true, {})).toBe(localUri);
  expect(() => databaseUri(false, {})).toThrow("MONGO_URI");
});
test("Atlas MONGO_URI takes precedence, with legacy compatibility", () => {
  const host = "cluster.example.org";
  const atlas = `mongodb+srv://${host}/sentinel`;
  expect(databaseUri(true, { MONGO_URI: atlas, MONGODB_URI: localUri })).toBe(
    atlas,
  );
  expect(databaseUri(false, { MONGODB_URI: localUri })).toBe(localUri);
});
test("an invalid or empty explicit URI never falls back or discloses the value", () => {
  for (const MONGO_URI of ["", "https://private.example.org/db"]) {
    expect(() => databaseUri(true, { MONGO_URI })).toThrow(
      /^Set MONGO_URI to a valid mongodb:\/\/ or mongodb\+srv:\/\/ connection string\.$/,
    );
  }
});
