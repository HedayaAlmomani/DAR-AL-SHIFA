#!/usr/bin/env node
// Quick script to add clinicId to all doctor.create() calls in tests
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const files = fs.readdirSync(__dirname).filter(f => f.endsWith(".test.js"));

for (const file of files) {
  const filePath = path.join(__dirname, file);
  let content = fs.readFileSync(filePath, "utf-8");

  // Skip if already updated (look for 'clinicId: ' in a create block)
  if (content.includes("clinicId: ") && content.includes("prisma.doctor.create")) {
    console.log(`✓ ${file} (already updated)`);
    continue;
  }

  // Add clinic fetch before each doctor.create
  // Pattern: match 'const doctor = await prisma.doctor.create({'
  // Insert 'const clinicId = await getDefaultClinicId();' before it

  content = content.replace(
    /(\n\s*)(const\s+\w+\s*=\s*await\s+prisma\.doctor\.create\(\{)/g,
    (match, indent, createLine) => {
      return `${indent}const clinicId = await getDefaultClinicId();${indent}${createLine}`;
    }
  );

  // Now add clinicId to each doctor.create data object
  // Find "data: {" and add "clinicId," after it (before other fields)
  content = content.replace(
    /(prisma\.doctor\.create\(\{\s*data:\s*\{)/g,
    (match) => {
      return match + "\n        clinicId,";
    }
  );

  fs.writeFileSync(filePath, content, "utf-8");
  console.log(`✓ ${file}`);
}

console.log("\n✅ All test files updated");
