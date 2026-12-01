
require("dotenv").config();

const mongoose = require("mongoose");
const ExcelJS = require("exceljs");
const ContestantProfile = require("./src/models/contestant.model");

async function exportContestants() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB Connected");

    const filter = {
      gender: { $regex: /^female$/i },
      status: "approved",
      rank: { $gt: 32 },
    };

    const femaleCount = await ContestantProfile.countDocuments(filter);

    console.log("--------------------------------");
    console.log(`Approved Female Contestants (Rank 33+): ${femaleCount}`);
    console.log("--------------------------------");

    const contestants = await ContestantProfile.find(filter)
      .sort({ rank: 1 })
      .lean();

    if (!contestants.length) {
      console.log("No matching contestants found.");
      return;
    }

    console.log(`Found ${contestants.length} contestants`);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "BorderBound";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Approved Girls Rank 33+");

    sheet.columns = [
      { header: "MongoDB ID", key: "_id", width: 28 },
      { header: "User ID", key: "userId", width: 28 },
      { header: "Application ID", key: "applicationId", width: 22 },
      { header: "Slug", key: "slug", width: 22 },
      { header: "Rank", key: "rank", width: 12 },
      { header: "Previous Rank", key: "previousRank", width: 15 },

      { header: "Full Name", key: "fullName", width: 25 },
      { header: "DOB", key: "dob", width: 18 },
      { header: "Age", key: "age", width: 10 },
      { header: "Gender", key: "gender", width: 12 },
      { header: "Mobile", key: "mobile", width: 18 },
      { header: "Email", key: "email", width: 30 },

      { header: "City", key: "city", width: 20 },
      { header: "State", key: "state", width: 20 },
      { header: "Permanent Address", key: "permanentAddress", width: 45 },

      { header: "Occupation", key: "occupation", width: 25 },
      { header: "Education", key: "education", width: 25 },
      { header: "Bio", key: "bio", width: 45 },

      { header: "Instagram", key: "instagram", width: 30 },
      { header: "Facebook", key: "facebook", width: 30 },
      { header: "YouTube", key: "youtube", width: 30 },
      { header: "Twitter", key: "twitter", width: 30 },

      { header: "Emergency Name", key: "emergencyName", width: 25 },
      { header: "Emergency Relation", key: "emergencyRelation", width: 20 },
      { header: "Emergency Phone", key: "emergencyPhone", width: 20 },

      { header: "Profile Photo URL", key: "profilePhotoUrl", width: 45 },
      { header: "Photo Provider", key: "profilePhotoProvider", width: 18 },

      { header: "Identity Proof URL", key: "identityProofUrl", width: 45 },
      { header: "Identity Proof Status", key: "identityProofStatus", width: 20 },
      { header: "Identity Proof Provider", key: "identityProofProvider", width: 20 },

      { header: "DOB Proof URL", key: "dobProofUrl", width: 45 },
      { header: "DOB Proof Status", key: "dobProofStatus", width: 20 },
      { header: "DOB Proof Provider", key: "dobProofProvider", width: 20 },

      { header: "Address Proof URL", key: "addressProofUrl", width: 45 },
      { header: "Address Proof Status", key: "addressProofStatus", width: 20 },
      { header: "Address Proof Provider", key: "addressProofProvider", width: 20 },

      { header: "Photograph Document URL", key: "photographUrl", width: 45 },
      { header: "Photograph Document Status", key: "photographStatus", width: 25 },
      { header: "Photograph Document Provider", key: "photographProvider", width: 25 },

      { header: "Other Documents", key: "otherDocuments", width: 60 },

      { header: "Terms Accepted", key: "termsAccepted", width: 15 },
      { header: "Terms Accepted At", key: "termsAcceptedAt", width: 22 },

      { header: "Registration Fee Paid", key: "registrationFeePaid", width: 20 },
      { header: "Registration Fee Amount", key: "registrationFeeAmount", width: 22 },
      { header: "Registration Fee Phase", key: "registrationFeePhase", width: 22 },
      { header: "Registration Payment ID", key: "registrationPaymentId", width: 28 },

      { header: "Status", key: "status", width: 18 },
      { header: "Rejection Reason", key: "rejectionReason", width: 35 },
      { header: "Is Live", key: "isLive", width: 12 },

      { header: "Total Valid Votes", key: "totalValidVotes", width: 18 },
      { header: "Last Vote Received", key: "lastVoteReceivedAt", width: 22 },

      { header: "Selection Status", key: "selectionStatus", width: 18 },
      { header: "Wild Card Selected", key: "isWildCardSelected", width: 18 },
      { header: "Certified At", key: "certifiedAt", width: 22 },

      { header: "Registration Started At", key: "registrationStartedAt", width: 22 },
      { header: "Confirmation Email Sent", key: "registrationConfirmationEmailSent", width: 24 },
      { header: "Payment Reminder Sent", key: "paymentReminderSent", width: 22 },
      { header: "Payment Reminder Sent At", key: "paymentReminderSentAt", width: 24 },

      { header: "Created At", key: "createdAt", width: 22 },
      { header: "Updated At", key: "updatedAt", width: 22 },
    ];

    const makeLink = (url) => {
      if (!url) return "";

      return {
        text: "View Document",
        hyperlink: url,
        tooltip: url,
      };
    };

    contestants.forEach((c) => {
      const documents = c.documents || [];

      const getDocument = (type) =>
        documents.find((d) => d.docType === type);

      const identity = getDocument("identity_proof");
      const dobProof = getDocument("dob_proof");
      const addressProof = getDocument("address_proof");
      const photograph = getDocument("photograph");

      const otherDocuments = documents
        .filter((d) => d.docType === "other")
        .map((d, index) => {
          return `Document ${index + 1}: ${d.url || ""} | Status: ${d.status || ""} | Provider: ${d.provider || ""}`;
        })
        .join("\n");

      sheet.addRow({
        _id: c._id?.toString() || "",
        userId: c.userId?.toString() || "",
        applicationId: c.applicationId,
        slug: c.slug,
        rank: c.rank,
        previousRank: c.previousRank,

        fullName: c.fullName,
        dob: c.dob,
        age: c.age,
        gender: c.gender,
        mobile: c.mobile,
        email: c.email,

        city: c.city,
        state: c.state,
        permanentAddress: c.permanentAddress,

        occupation: c.occupation,
        education: c.education,
        bio: c.bio,

        instagram: c.socialMedia?.instagram,
        facebook: c.socialMedia?.facebook,
        youtube: c.socialMedia?.youtube,
        twitter: c.socialMedia?.twitter,

        emergencyName: c.emergencyContact?.name,
        emergencyRelation: c.emergencyContact?.relation,
        emergencyPhone: c.emergencyContact?.phone,

        profilePhotoUrl: makeLink(c.profilePhotoUrl),
        profilePhotoProvider: c.profilePhotoProvider,

        identityProofUrl: makeLink(identity?.url),
        identityProofStatus: identity?.status || "",
        identityProofProvider: identity?.provider || "",

        dobProofUrl: makeLink(dobProof?.url),
        dobProofStatus: dobProof?.status || "",
        dobProofProvider: dobProof?.provider || "",

        addressProofUrl: makeLink(addressProof?.url),
        addressProofStatus: addressProof?.status || "",
        addressProofProvider: addressProof?.provider || "",

        photographUrl: makeLink(photograph?.url),
        photographStatus: photograph?.status || "",
        photographProvider: photograph?.provider || "",

        otherDocuments,

        termsAccepted: c.termsAccepted,
        termsAcceptedAt: c.termsAcceptedAt,

        registrationFeePaid: c.registrationFeePaid,
        registrationFeeAmount: c.registrationFeeAmount,
        registrationFeePhase: c.registrationFeePhase,
        registrationPaymentId: c.registrationPaymentId?.toString() || "",

        status: c.status,
        rejectionReason: c.rejectionReason,
        isLive: c.isLive,

        totalValidVotes: c.totalValidVotes,
        lastVoteReceivedAt: c.lastVoteReceivedAt,

        selectionStatus: c.selectionStatus,
        isWildCardSelected: c.isWildCardSelected,
        certifiedAt: c.certifiedAt,

        registrationStartedAt: c.registrationStartedAt,
        registrationConfirmationEmailSent: c.registrationConfirmationEmailSent,
        paymentReminderSent: c.paymentReminderSent,
        paymentReminderSentAt: c.paymentReminderSentAt,

        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      });
    });

    const header = sheet.getRow(1);

    header.font = {
      bold: true,
      color: { argb: "FFFFFFFF" },
      size: 11,
    };

    header.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF181818" },
    };

    header.height = 35;

    header.alignment = {
      vertical: "middle",
      horizontal: "center",
      wrapText: true,
    };

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;

      row.height = 35;

      row.eachCell((cell) => {
        cell.alignment = {
          vertical: "middle",
          horizontal: "left",
          wrapText: true,
        };

        if (
          cell.value &&
          typeof cell.value === "object" &&
          cell.value.hyperlink
        ) {
          cell.font = {
            color: { argb: "FF0563C1" },
            underline: true,
          };
        }
      });
    });

    sheet.getColumn("rank").eachCell((cell, rowNumber) => {
      if (rowNumber > 1) {
        cell.font = {
          bold: true,
          color: { argb: "FFB45309" },
        };

        cell.alignment = {
          horizontal: "center",
          vertical: "middle",
        };
      }
    });

    [
      "identityProofStatus",
      "dobProofStatus",
      "addressProofStatus",
      "photographStatus",
    ].forEach((key) => {
      sheet.getColumn(key).eachCell((cell, rowNumber) => {
        if (rowNumber === 1 || !cell.value) return;

        const value = String(cell.value).toLowerCase();

        if (value === "verified") {
          cell.font = { bold: true, color: { argb: "FF15803D" } };
        } else if (value === "rejected") {
          cell.font = { bold: true, color: { argb: "FFDC2626" } };
        } else {
          cell.font = { color: { argb: "FFD97706" } };
        }
      });
    });

    sheet.views = [
      {
        state: "frozen",
        ySplit: 1,
        xSplit: 2,
      },
    ];

    sheet.autoFilter = {
      from: "A1",
      to: `${sheet.getColumn(sheet.columnCount).letter}1`,
    };

    const fileName = "Approved_Female_Contestants_Rank_33_Onwards.xlsx";

    await workbook.xlsx.writeFile(fileName);

    console.log("--------------------------------");
    console.log("EXCEL EXPORT SUCCESSFUL");
    console.log(`Total Approved Female Contestants: ${contestants.length}`);
    console.log(`File: ${fileName}`);
    console.log("--------------------------------");

  } catch (error) {
    console.error("Export Error:", error);
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

exportContestants();
