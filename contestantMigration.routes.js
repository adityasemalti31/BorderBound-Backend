
const express = require("express");
const multer = require("multer");
const ContestantProfile = require("./src/models/contestant.model");
const { uploadFile } = require("./src/services/upload.service");

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 11 }
});

router.put(
  "/:id",
  upload.fields([
    { name: "profilePhoto", maxCount: 1 },
    { name: "documents", maxCount: 10 }
  ]),
  async (req, res) => {
    try {
      const profile = await ContestantProfile.findOne({
        applicationId: req.params.id
      });

      if (!profile) {
        return res.status(404).json({
          success: false,
          message: "Contestant not found"
        });
      }

      if (req.files?.profilePhoto?.[0]) {
        const file = req.files.profilePhoto[0];

        const result = await uploadFile(
          file.buffer,
          file.originalname,
          "contestant_photos"
        );

        profile.profilePhotoUrl = result.url;
        profile.profilePhotoProvider = result.provider;
      }

      if (req.files?.documents?.length) {
        profile.documents = [];

        for (const file of req.files.documents) {
          const result = await uploadFile(
            file.buffer,
            file.originalname,
            "borderbound_docs"
          );

          profile.documents.push({
            docType: "other",
            url: result.url,
            publicId: result.publicId || "",
            provider: result.provider,
            status: "pending",
            uploadedAt: new Date()
          });
        }
      }

      await profile.save();

      res.json({
        success: true,
        message: "Media updated successfully",
        profilePhotoUrl: profile.profilePhotoUrl,
        documents: profile.documents
      });

    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }
);

module.exports = router;

