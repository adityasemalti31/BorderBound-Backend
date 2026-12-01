
require("dotenv").config();

const mongoose = require("mongoose");
const ExcelJS = require("exceljs");
const axios = require("axios");
const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");

const ContestantProfile = require("./src/models/contestant.model");

const BACKUP_DIR = path.join(__dirname, "Contestant_Backup");
const PHOTO_DIR = path.join(BACKUP_DIR, "Profile_Photos");
const ID_DIR = path.join(BACKUP_DIR, "ID_Documents");

const CONCURRENCY = 8;

function safeName(name) {
  return (name || "Unknown")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
    .replace(/\s+/g, "_")
    .substring(0, 80);
}

function getExtension(url, contentType, disposition) {
  const allowed = [
    ".jpg", ".jpeg", ".png", ".webp", ".gif", ".pdf"
  ];

  try {
    const ext = path.extname(new URL(url).pathname).toLowerCase();
    if (allowed.includes(ext)) return ext;
  } catch {}

  const match = disposition?.match(/filename="?([^";]+)"?/i);

  if (match) {
    const ext = path.extname(match[1]).toLowerCase();
    if (allowed.includes(ext)) return ext;
  }

  const types = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "application/pdf": ".pdf"
  };

  return types[contentType.split(";")[0].trim()] || ".bin";
}

function getExistingFiles(folder) {
  return new Set(
    fs.readdirSync(folder).map(file => path.parse(file).name)
  );
}

async function downloadFile(task) {
  const {
    url,
    folder,
    baseName,
    type
  } = task;

  if (!url) throw new Error("URL missing");

  const response = await axios.get(url, {
    responseType: "stream",
    timeout: 90000,
    maxRedirects: 5,
    validateStatus: status => status >= 200 && status < 300
  });

  const contentType = (
    response.headers["content-type"] || ""
  ).toLowerCase();

  const disposition = response.headers["content-disposition"] || "";

  const valid = type === "photo"
    ? contentType.startsWith("image/")
    : (
        contentType.startsWith("image/") ||
        contentType.includes("application/pdf") ||
        contentType.includes("application/octet-stream")
      );

  if (!valid) {
    response.data.destroy();
    throw new Error(`Invalid content type: ${contentType}`);
  }

  const ext = getExtension(url, contentType, disposition);
  const fileName = baseName + ext;
  const finalPath = path.join(folder, fileName);

  try {
    await pipeline(
      response.data,
      fs.createWriteStream(finalPath)
    );

    return fileName;
  } catch (error) {
    if (fs.existsSync(finalPath)) {
      fs.unlinkSync(finalPath);
    }
    throw error;
  }
}

async function backupContestants() {
  try {
    fs.mkdirSync(PHOTO_DIR, { recursive: true });
    fs.mkdirSync(ID_DIR, { recursive: true });

    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected");

    const contestants = await ContestantProfile.find({
      status: { $regex: /^approved$/i }
    })
      .select(
        "_id applicationId fullName profilePhotoUrl documents status"
      )
      .sort({ createdAt: -1 })
      .lean();

    console.log(`Total Approved: ${contestants.length}`);

    if (!contestants.length) return;

    const photoExisting = getExistingFiles(PHOTO_DIR);
    const idExisting = getExistingFiles(ID_DIR);

    const tasks = [];

    // Generate download tasks
    for (const c of contestants) {
      const appId = c.applicationId || c._id.toString();

      const baseName =
        `${safeName(c.fullName)}_${safeName(appId)}`;

      // Profile Photo
      if (c.profilePhotoUrl) {
        tasks.push({
          contestant: c,
          url: c.profilePhotoUrl,
          folder: PHOTO_DIR,
          baseName,
          type: "photo",
          existing: photoExisting,
          label: "Profile Photo"
        });
      } else {
        tasks.push({
          contestant: c,
          type: "missing",
          label: "Profile Photo",
          error: "URL missing"
        });
      }

      // All Documents
      const documents = c.documents || [];

      if (!documents.length) {
        tasks.push({
          contestant: c,
          type: "missing",
          label: "ID Documents",
          error: "No documents found"
        });
      }

      documents.forEach((doc, index) => {
        const docType = doc.docType || "other";

        const documentName =
          `${baseName}_${safeName(docType)}_${index + 1}`;

        tasks.push({
          contestant: c,
          url: doc.url,
          folder: ID_DIR,
          baseName: documentName,
          type: "document",
          docType,
          existing: idExisting,
          label: docType
        });
      });
    }

    console.log(`Total Files to Process: ${tasks.length}`);

    const results = new Array(tasks.length);

    let nextIndex = 0;
    let completed = 0;
    let downloaded = 0;
    let existing = 0;
    let failed = 0;
    let missing = 0;

    async function worker() {
      while (true) {
        const index = nextIndex++;

        if (index >= tasks.length) return;

        const task = tasks[index];
        const c = task.contestant;

        const result = {
          mongoId: c._id.toString(),
          applicationId: c.applicationId || "",
          name: c.fullName || "",
          type: task.label,
          docType: task.docType || "",
          url: task.url || "",
          fileName: "",
          status: "",
          error: ""
        };

        try {
          if (task.type === "missing") {
            result.status = "MISSING";
            result.error = task.error;
            missing++;
          } else if (!task.url) {
            result.status = "MISSING";
            result.error = "Document URL missing";
            missing++;
          } else if (task.existing.has(task.baseName)) {
            result.status = "ALREADY EXISTS";
            result.fileName = Array.from(
              task.existingFiles || []
            ).find(f => path.parse(f).name === task.baseName) || "";

            // Recover filename from existing directory
            const folderFiles = fs.readdirSync(task.folder);
            result.fileName = folderFiles.find(
              f => path.parse(f).name === task.baseName
            ) || "";

            existing++;
          } else {
            const fileName = await downloadFile(task);

            task.existing.add(task.baseName);

            result.fileName = fileName;
            result.status = "DOWNLOADED";

            downloaded++;
          }
        } catch (error) {
          result.status = "FAILED";
          result.error = error.message;
          failed++;
        }

        results[index] = result;

        completed++;

        console.log(
          `[${completed}/${tasks.length}] ${c.fullName} | ${task.label} | ${result.status}`
        );
      }
    }

    const workers = Array.from(
      { length: Math.min(CONCURRENCY, tasks.length) },
      () => worker()
    );

    await Promise.all(workers);

    // Excel Report
    const workbook = new ExcelJS.Workbook();

    workbook.creator = "BorderBound";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Media Backup");

    sheet.columns = [
      { header: "MongoDB ID", key: "mongoId", width: 30 },
      { header: "Application ID", key: "applicationId", width: 25 },
      { header: "Name", key: "name", width: 30 },
      { header: "Media Type", key: "type", width: 25 },
      { header: "Document Type", key: "docType", width: 25 },
      { header: "Original URL", key: "url", width: 55 },
      { header: "Downloaded File", key: "fileName", width: 45 },
      { header: "Status", key: "status", width: 20 },
      { header: "Error", key: "error", width: 45 }
    ];

    results.forEach(result => {
      sheet.addRow(result);
    });

    const header = sheet.getRow(1);

    header.font = {
      bold: true,
      color: { argb: "FFFFFFFF" },
      size: 11
    };

    header.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF181818" }
    };

    header.height = 30;

    header.alignment = {
      vertical: "middle",
      horizontal: "center",
      wrapText: true
    };

    sheet.views = [
      { state: "frozen", ySplit: 1, xSplit: 2 }
    ];

    sheet.autoFilter = {
      from: "A1",
      to: "I1"
    };

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;

      row.height = 25;

      row.eachCell(cell => {
        cell.alignment = {
          vertical: "middle",
          wrapText: true
        };
      });
    });

    const reportPath = path.join(
      BACKUP_DIR,
      "Approved_Backup_Report.xlsx"
    );

    await workbook.xlsx.writeFile(reportPath);

    console.log("\n========== BACKUP COMPLETE ==========");
    console.log(`Approved Contestants: ${contestants.length}`);
    console.log(`Total Files: ${tasks.length}`);
    console.log(`Downloaded: ${downloaded}`);
    console.log(`Already Exists: ${existing}`);
    console.log(`Failed: ${failed}`);
    console.log(`Missing: ${missing}`);
    console.log(`Backup Folder: ${BACKUP_DIR}`);
    console.log(`Excel Report: ${reportPath}`);
    console.log("=====================================");

  } catch (error) {
    console.error("Backup Error:", error);
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
      console.log("MongoDB Disconnected");
    }
  }
}

backupContestants();
