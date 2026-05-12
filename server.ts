import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import cors from "cors";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());

  // API Route for sending contact emails (proxy to hidden destination)
  app.post("/api/contact", async (req, res) => {
    const { subject, message, from_name, user_email } = req.body;

    if (!subject || !message) {
      return res.status(400).json({ error: "Subject and message are required" });
    }

    try {
      // Use formsubmit.co as a free delivery engine (no API key needed)
      // The destination email is defined here server-side, hidden from the client.
      const destination = "oscarche2010@gmail.com";
      
      const payload = {
        subject: `[ScoutStock Support] ${subject}`,
        message: message,
        from_name: from_name || "Utilisateur ScoutStock",
        user_email: user_email || "N/A",
        _subject: `[ScoutStock Support] ${subject}`, // for FormSubmit specifically
        _template: "table",
        _captcha: "false"
      };

      const response = await fetch(`https://formsubmit.co/ajax/${destination}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify(payload)
      });

      const result = await response.json();

      if (response.ok) {
        res.json({ success: true, message: "Email sent successfully" });
      } else {
        console.error("FormSubmit Error:", result);
        res.status(500).json({ error: "Failed to send email through provider" });
      }
    } catch (error) {
      console.error("Server Error sending email:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
