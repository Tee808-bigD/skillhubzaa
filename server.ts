import express from "express";
import crypto from "crypto";
import http from "http";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { WebSocketServer, WebSocket } from "ws";
import { AccessToken } from "livekit-server-sdk";

export function createApiApp() {
  const app = express();

  app.use(express.json());
  app.use((req, _res, next) => {
    if (req.url.startsWith("/.netlify/functions/api")) {
      const stripped = req.url.slice("/.netlify/functions/api".length);
      req.url = `/api${stripped.startsWith("/") ? stripped : `/${stripped}`}`;
    }
    next();
  });

  // Helper to initialize Gemini SDK safely
  const getAi = () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  };

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // AI Endpoint: Generate Post Draft
  app.post("/api/ai/generate-post", async (req, res) => {
    try {
      const { topic, tone = "engaging", category = "general" } = req.body || {};
      const ai = getAi();
      
      if (!ai) {
        return res.json({
          content: `🚀 Just thinking about ${topic || "innovation"} today! What are your thoughts on where this is heading in the next 5 years? #tech #${category}`,
          tags: ["tech", category, "innovation"],
          suggestedPoll: topic ? { question: `Is ${topic} the future?`, options: ["Absolutely Yes", "Needs Time", "Overhyped"] } : null
        });
      }

      const prompt = `You are a social media expert creating an engaging, modern post for an activity feed.
Topic/Keywords: "${topic || "tech trends, modern design, productivity"}"
Tone: ${tone}
Category: ${category}

Respond with pure JSON object matching this structure:
{
  "content": "A compelling 2-4 sentence post text with relevant emojis and call to action",
  "tags": ["tag1", "tag2", "tag3"],
  "poll": {
    "question": "A relevant engaging poll question related to the topic (or empty string if not applicable)",
    "options": ["Option A", "Option B", "Option C"]
  }
}`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      const jsonText = response.text || "{}";
      const parsed = JSON.parse(jsonText);

      res.json({
        content: parsed.content || `Excited to explore ${topic || "new ideas"} today!`,
        tags: parsed.tags || ["trending", "discussion"],
        suggestedPoll: parsed.poll?.question ? parsed.poll : null,
      });
    } catch (err: any) {
      console.error("AI Generate Post error:", err);
      res.status(500).json({ error: err.message || "Failed to generate post draft" });
    }
  });

  // AI Endpoint: Summarize Feed Highlights
  app.post("/api/ai/summarize-feed", async (req, res) => {
    try {
      const { posts = [] } = req.body || {};
      const ai = getAi();

      if (!ai || posts.length === 0) {
        return res.json({
          summary: [
            "🔥 AI & Tech discussions dominate today's feed with updates on modern web tooling.",
            "🎨 Product design trends emphasize minimal UI and refined micro-interactions.",
            "🚀 Community members are actively sharing workspace setups and poll insights."
          ]
        });
      }

      const postsSnippet = posts.slice(0, 8).map((p: any) => `- Author: ${p.author.name}, Content: "${p.content}"`).join("\n");
      const prompt = `Summarize the top 3 key highlights from this social feed into crisp, engaging bullet points with emojis:

${postsSnippet}

Return pure JSON:
{
  "summary": [
    "Bullet point 1 with emoji",
    "Bullet point 2 with emoji",
    "Bullet point 3 with emoji"
  ]
}`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      const parsed = JSON.parse(response.text || "{}");
      res.json({
        summary: parsed.summary || [
          "✨ Active discussions across AI tools, user experience, and full-stack performance.",
          "💡 High engagement on interactive polls and code architecture showcases.",
          "📈 Community members are connecting over creative workflows."
        ],
      });
    } catch (err: any) {
      console.error("AI Summarize error:", err);
      res.status(500).json({ error: err.message || "Failed to summarize feed" });
    }
  });

  // AI Endpoint: Smart Replies for Comments
  app.post("/api/ai/smart-reply", async (req, res) => {
    try {
      const { postContent } = req.body || {};
      const ai = getAi();

      if (!ai || !postContent) {
        return res.json({
          suggestions: [
            "Great insight! Thanks for sharing this 👏",
            "Totally agree with this approach 🔥",
            "Would love to see a follow-up on this topic!"
          ]
        });
      }

      const prompt = `Given this social media post content: "${postContent}"
Provide 3 short, natural, friendly comment suggestions (1 sentence each) that a user could click to reply.

Return pure JSON:
{
  "suggestions": ["Suggestion 1", "Suggestion 2", "Suggestion 3"]
}`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      const parsed = JSON.parse(response.text || "{}");
      res.json({
        suggestions: parsed.suggestions || [
          "Great perspective on this! 🚀",
          "Thanks for sharing, super useful insights.",
          "Interesting points, definitely worth bookmarking."
        ]
      });
    } catch (err: any) {
      console.error("AI Smart Reply error:", err);
      res.status(500).json({ error: err.message || "Failed to generate smart replies" });
    }
  });

  // AI Endpoint: SkillHub ZA Career Roadmap Generator
  app.post("/api/ai/career-roadmap", async (req, res) => {
    try {
      const { careerField, educationLevel, location = "South Africa" } = req.body || {};
      const ai = getAi();

      if (!ai) {
        return res.json({
          field: careerField || "Software Engineering",
          summary: `Personalized South African learning pathway for ${careerField || "Software Engineering"} in ${location}.`,
          steps: [
            {
              phase: "Step 1: Core Fundamentals (Months 1-2)",
              title: "Foundational Skills & Certification",
              description: "Complete foundational course on SkillHub ZA and earn your SETA-recognized NQF level badge.",
              recommendedCourses: ["Full-Stack Software Development", "Digital Marketing Basics"]
            },
            {
              phase: "Step 2: Practical Experience (Months 3-5)",
              title: "Portfolio & Practical Work",
              description: "Build 3 real-world projects and list your services on the SkillHub ZA Youth Freelance Marketplace.",
              recommendedCourses: ["Git & Cloud Deployment", "Freelance Service Setup"]
            },
            {
              phase: "Step 3: SETA Learnership Placement (Months 6-12)",
              title: "Funded Workplace Learnership",
              description: "Apply for MICT SETA or BankSETA sponsored learnerships with monthly stipends ranging R4,500 - R7,000.",
              recommendedCourses: ["MICT SETA Systems Development Learnership"]
            },
            {
              phase: "Step 4: Industry & Career Growth (Year 2+)",
              title: "Junior Role or Tech Enterprise",
              description: "Book 1-on-1 mentorship sessions with South African industry leaders and apply for permanent roles."
            }
          ],
          recommendedSeta: "MICT SETA / Services SETA",
          keySkillsToMaster: ["Problem Solving", "Modern Web Frameworks", "Agile Workflows", "Communication"]
        });
      }

      const prompt = `You are the lead AI Career Advisor for SkillHub ZA, South Africa's premier youth skills & SETA learnership platform.
Create a personalized 4-step South African career roadmap for a youth aiming for:
Target Field: "${careerField || "Full Stack Web Development"}"
Current Education Level: "${educationLevel || "Matric / Grade 12"}"
Location: "${location}"

Respond with pure JSON object:
{
  "field": "${careerField}",
  "summary": "2 sentence encouraging overview of career prospects in South Africa",
  "steps": [
    {
      "phase": "Step 1: Core Fundamentals",
      "title": "Title of step",
      "description": "Clear actionable description relevant to SA youth",
      "recommendedCourses": ["Course A", "Course B"]
    },
    {
      "phase": "Step 2: Practical Projects",
      "title": "Title of step",
      "description": "Clear actionable description",
      "recommendedCourses": ["Project 1"]
    },
    {
      "phase": "Step 3: SETA Learnership Placement",
      "title": "Title of step",
      "description": "Clear description mentioning SETA learnerships & stipends in ZAR"
    },
    {
      "phase": "Step 4: Professional Employment",
      "title": "Title of step",
      "description": "Clear description on mentorship and long-term career growth"
    }
  ],
  "recommendedSeta": "Name of relevant SA SETA (e.g. MICT SETA, EWSETA, BankSETA)",
  "keySkillsToMaster": ["Skill 1", "Skill 2", "Skill 3", "Skill 4"]
}`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      const parsed = JSON.parse(response.text || "{}");
      res.json(parsed);
    } catch (err: any) {
      console.error("AI Roadmap error:", err);
      res.status(500).json({ error: err.message || "Failed to generate roadmap" });
    }
  });

  // AI Endpoint: Generate Post Caption & Hashtags
  app.post("/api/ai/generate-caption", async (req, res) => {
    try {
      const { prompt: userPrompt } = req.body || {};
      const ai = getAi();

      if (!ai || !userPrompt) {
        return res.json({
          caption: `🚀 Project Milestone: ${userPrompt || "Achieved new milestone in trade and skills!"}. Dedicated to quality execution and community impact.`,
          hashtags: "#SkillHub #SouthAfrica #Craftsmanship #YouthSkills #TradeExcellence"
        });
      }

      const prompt = `You are a social media specialist creating an engaging caption and hashtags for a project update on SkillHub.
User Input: "${userPrompt}"

Respond with pure JSON object:
{
  "caption": "An inspiring, high-impact 2-3 sentence post caption with relevant emojis",
  "hashtags": "#SkillHub #SouthAfrica #CategoryHashtag #SkillHashtag"
}`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      const parsed = JSON.parse(response.text || "{}");
      res.json({
        caption: parsed.caption || `🚀 Project Milestone: ${userPrompt}`,
        hashtags: parsed.hashtags || "#SkillHub #SouthAfrica #Craftsmanship"
      });
    } catch (err: any) {
      console.error("AI Caption error:", err);
      res.status(500).json({ error: err.message || "Failed to generate caption" });
    }
  });

  // AI Endpoint: SETA-Aligned CV & Cover Letter Generator
  app.post("/api/ai/cv-builder", async (req, res) => {
    try {
      const { name, location, targetRole, education, skills = [] } = req.body || {};
      const ai = getAi();

      if (!ai) {
        return res.json({
          professionalSummary: `Driven and enthusiastic ${targetRole || "Junior Developer"} based in ${location || "Johannesburg, SA"}. Possesses strong technical foundations in ${(skills || []).join(", ") || "problem solving and teamwork"}, seeking a SETA learnership or entry-level role.`,
          keySkillsFormatted: (skills.length ? skills : ["Problem Solving", "Teamwork", "Computer Literacy"]).map((s: string) => `• ${s}`),
          suggestedCoverLetter: `Dear Hiring Manager,\n\nI am writing to express my strong interest in the ${targetRole || "Learnership Opportunity"} at your organization. Having completed relevant skills training on SkillHub ZA and holding a ${education || "Matric Certificate"}, I am eager to apply my skills to add value to your team.\n\nThank you for considering my application.\n\nSincerely,\n${name || "Applicant"}`
        });
      }

      const prompt = `You are a professional HR specialist in South Africa crafting SETA-aligned CV profiles for young South Africans.
Applicant Name: "${name}"
Location: "${location}"
Target Role: "${targetRole}"
Education Level: "${education}"
Key Skills: "${skills.join(", ")}"

Respond with pure JSON object:
{
  "professionalSummary": "High-impact 3-sentence executive summary for CV",
  "keySkillsFormatted": ["• Bullet skill 1", "• Bullet skill 2", "• Bullet skill 3", "• Bullet skill 4"],
  "suggestedCoverLetter": "Full polite, professional 3-paragraph South African cover letter for learnership/job application"
}`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      const parsed = JSON.parse(response.text || "{}");
      res.json(parsed);
    } catch (err: any) {
      console.error("AI CV Builder error:", err);
      res.status(500).json({ error: err.message || "Failed to generate CV" });
    }
  });

  // ==========================================
  // Django REST Framework (DRF) Live Endpoints
  // ==========================================

  // In-memory data store replicating Django Models & Data
  let dbPosts: any[] = [
    {
      id: "post_1",
      author: {
        id: "usr_elena",
        username: "elena_design",
        first_name: "Elena",
        last_name: "Rostova",
        full_name: "Elena Rostova",
        bio: "Top Rated Lead Brand & UI/UX Designer in Berlin, Germany.",
        avatar: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=400&auto=format&fit=crop&q=80",
        location: "Berlin, Germany",
        province: "Berlin",
        skills: ["Brand Identity", "Figma", "Logo Design", "Design Systems"],
        is_creator: true,
        role: "mentor",
        seta_verified: true,
        verified: true,
        badge: "Top Rated Pro"
      },
      content: "Just finished a brand identity package for a fintech startup in London. Loved working on this modern logo! 🎨 #Branding #Figma #DesignSystems",
      media_type: "image",
      media_url: "https://images.unsplash.com/photo-1626785774573-4b799315345d?w=800&auto=format&fit=crop&q=80",
      video_url: null,
      category: "Design & Creative",
      hashtags: ["Branding", "Figma", "DesignSystems", "Fintech"],
      created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 2).toISOString(),
      likes_count: 84,
      comments_count: 12,
      is_liked: false,
      comments: [
        {
          id: "cmt_1",
          author: { username: "david_cloud", full_name: "David Kim", avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&auto=format&fit=crop&q=80" },
          content: "The typography choice is immaculate! Clean and modern.",
          created_at: new Date(Date.now() - 3600000).toISOString()
        }
      ]
    },
    {
      id: "post_2",
      author: {
        id: "usr_lerato_solar",
        username: "lerato_solar",
        first_name: "Lerato",
        last_name: "Khumalo",
        full_name: "Lerato Khumalo",
        bio: "Certified Solar PV installer & electrical apprentice in Durban.",
        avatar: "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=200&auto=format&fit=crop&q=80",
        location: "Durban, KwaZulu-Natal",
        province: "KwaZulu-Natal",
        skills: ["Solar PV Installation", "EWSETA Certified", "Inverter Wiring"],
        is_creator: true,
        role: "youth",
        seta_verified: true,
        verified: true,
        badge: "Artisan Pro"
      },
      content: "Finished another 5kW hybrid solar installation today in Umhlanga! Clean cable management and full backup power. ☀️🔋",
      media_type: "image",
      media_url: "https://images.unsplash.com/photo-1508873696983-2df5293cb325?w=800&auto=format&fit=crop&q=80",
      video_url: null,
      category: "Green Energy & Trades",
      hashtags: ["SolarSA", "Trades", "CleanEnergy", "Durban"],
      created_at: new Date(Date.now() - 3600000 * 8).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 8).toISOString(),
      likes_count: 28,
      comments_count: 5,
      is_liked: true,
      comments: []
    }
  ];

  let dbEvents = [
    {
      id: "evt_1",
      title: "Gauteng Youth Tech & Freelance Summit 2026",
      description: "Join 500+ aspiring software engineers, artisans, and startup founders at the Tshimologong Digital Innovation Precinct in Braamfontein.",
      date: "2026-11-15T09:00:00Z",
      date_badge: "Nov 15",
      location: "Tshimologong Precinct, Braamfontein, JHB",
      organizer: {
        id: "usr_thando_808",
        username: "thando_dev",
        full_name: "Thando Mzobe",
        avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80"
      },
      image_url: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800&auto=format&fit=crop&q=80",
      category: "Hackathon & Summit",
      attendees_count: 142,
      is_attending: true,
      created_at: new Date().toISOString()
    },
    {
      id: "evt_2",
      title: "Cape Town Solar & Green Tech Hands-On Workshop",
      description: "Learn practical hybrid inverter wiring, battery storage sizing, and South African SANS compliance standards with certified EWSETA mentors.",
      date: "2026-11-28T10:00:00Z",
      date_badge: "Nov 28",
      location: "Woodstock Exchange, Cape Town",
      organizer: {
        id: "usr_lerato_solar",
        username: "lerato_solar",
        full_name: "Lerato Khumalo",
        avatar: "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=200&auto=format&fit=crop&q=80"
      },
      image_url: "https://images.unsplash.com/photo-1509391365360-2e959784a276?w=800&auto=format&fit=crop&q=80",
      category: "Hands-on Workshop",
      attendees_count: 88,
      is_attending: false,
      created_at: new Date().toISOString()
    }
  ];

  let dbServices: any[] = [
    {
      id: "srv_1",
      title: "Modern React & Python Django Web Development",
      description: "Custom web applications, responsive landing pages, and RESTful API integrations built to high performance standards.",
      provider: {
        id: "usr_thando_808",
        username: "thando_dev",
        full_name: "Thando Mzobe",
        avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80"
      },
      price: "1850.00",
      price_unit: "project",
      category: "web_dev",
      image_url: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=600&auto=format&fit=crop&q=80",
      phone: "+27 72 345 6789",
      deliverables: ["Responsive UI", "REST API Integration", "1 Month Support"],
      verified_youth: true,
      location_name: "Braamfontein, Johannesburg",
      latitude: -26.1929,
      longitude: 28.0305,
      created_at: new Date().toISOString()
    },
    {
      id: "srv_2",
      title: "Home & Business Solar System Assessment & Installation",
      description: "Full site survey, battery calculation, CoC certification assistance, and safe inverter setup.",
      provider: {
        id: "usr_lerato_solar",
        username: "lerato_solar",
        full_name: "Lerato Khumalo",
        avatar: "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=200&auto=format&fit=crop&q=80"
      },
      price: "850.00",
      price_unit: "day",
      category: "solar_repair",
      image_url: "https://images.unsplash.com/photo-1508873696983-2df5293cb325?w=600&auto=format&fit=crop&q=80",
      phone: "+27 83 234 5678",
      deliverables: ["Safety inspection", "Inverter wiring", "Load testing"],
      verified_youth: true,
      location_name: "Florida Rd, Durban",
      latitude: -29.8587,
      longitude: 31.0218,
      created_at: new Date().toISOString()
    },
    {
      id: "srv_3",
      title: "Emergency Geyser, Copper Piping & Leak Detection",
      description: "PIRB-aligned residential & commercial plumbing repairs, solar geyser conversions, and pressure valve installs.",
      provider: {
        id: "usr_khaya_plumb",
        username: "khaya_plumb",
        full_name: "Khaya Ndlovu",
        avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80"
      },
      price: "650.00",
      price_unit: "project",
      category: "trades",
      image_url: "https://images.unsplash.com/photo-1581578731548-c646400cc695?w=600&auto=format&fit=crop&q=80",
      phone: "+27 82 411 9021",
      deliverables: ["Same-day callout", "Parts warranty", "Pressure test"],
      verified_youth: true,
      location_name: "Vilakazi St, Soweto",
      latitude: -26.2678,
      longitude: 27.8585,
      created_at: new Date().toISOString()
    },
    {
      id: "srv_4",
      title: "Brand Identity, Figma UI Systems & Pitch Decks",
      description: "Clean visual identities, design systems, and startup pitch decks tailored for African founders.",
      provider: {
        id: "usr_elena_design",
        username: "elena_design",
        full_name: "Elena Rostova",
        avatar: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&auto=format&fit=crop&q=80"
      },
      price: "2400.00",
      price_unit: "project",
      category: "graphic_design",
      image_url: "https://images.unsplash.com/photo-1561070791-2526d30994b5?w=600&auto=format&fit=crop&q=80",
      phone: "+27 71 982 3340",
      deliverables: ["Figma source kit", "Brand guidelines", "Social launch kit"],
      verified_youth: true,
      location_name: "Bree Street, Cape Town",
      latitude: -33.9249,
      longitude: 18.4241,
      created_at: new Date().toISOString()
    }
  ];

  // Django Backend Metadata & Architecture Info
  app.get("/api/django/summary", (req, res) => {
    res.json({
      status: "ready",
      project_name: "skillhub_backend",
      app_name: "core",
      framework: "Django 5.0+ & Django REST Framework",
      database: "PostgreSQL (Production) / SQLite3 (Development)",
      custom_user_model: "core.User",
      models: [
        { name: "User", description: "Custom User extending AbstractUser (bio, avatar, location, skills, is_creator, role, province, seta_verified)" },
        { name: "Profile", description: "OneToOne model with phone, education_level, matric_year, certificates_count" },
        { name: "Post", description: "Feed posts with author, content, media_type, media_url, video_url, category, hashtags" },
        { name: "Comment", description: "Comments linked to Post and Author with timestamp" },
        { name: "Like", description: "Unique likes with unique_together constraint on (post, user)" },
        { name: "Event", description: "Community events, summits, and workshops with RSVPs" },
        { name: "Service", description: "Youth freelance & artisan service marketplace listings" },
        { name: "Reel", description: "Short video reels with video_url, caption, audio_track" },
        { name: "Message", description: "Direct 1-on-1 messages between users" }
      ],
      endpoints: [
        { path: "/api/posts/", method: "GET/POST", description: "List and create social feed posts" },
        { path: "/api/posts/{id}/like/", method: "POST", description: "Toggle like on post" },
        { path: "/api/posts/{id}/comments/", method: "GET/POST", description: "View and add comments" },
        { path: "/api/events/", method: "GET/POST", description: "Community events list and creation" },
        { path: "/api/events/{id}/rsvp/", method: "POST", description: "RSVP to an event" },
        { path: "/api/services/", method: "GET/POST", description: "Freelance service listings" },
        { path: "/api/reels/", method: "GET/POST", description: "Short video reels" },
        { path: "/api/users/", method: "GET", description: "SkillHub users list & profiles" },
        { path: "/api/users/me/", method: "GET", description: "Current authenticated user profile" }
      ],
      files_generated: [
        "skillhub_backend/manage.py",
        "skillhub_backend/requirements.txt",
        "skillhub_backend/.env.example",
        "skillhub_backend/skillhub_backend/settings.py",
        "skillhub_backend/skillhub_backend/urls.py",
        "skillhub_backend/skillhub_backend/wsgi.py",
        "skillhub_backend/skillhub_backend/asgi.py",
        "skillhub_backend/core/models.py",
        "skillhub_backend/core/admin.py",
        "skillhub_backend/core/serializers.py",
        "skillhub_backend/core/views.py",
        "skillhub_backend/core/urls.py",
        "skillhub_backend/core/signals.py",
        "skillhub_backend/README.md"
      ]
    });
  });

  // ==========================================
  // JWT Authentication Endpoints (SimpleJWT)
  // ==========================================
  const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString("hex");
  const blacklistedTokens = new Set<string>();

  const hashPassword = (password: string): string => {
    const salt = crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(password, salt, 64).toString("hex");
    return `${salt}:${derived}`;
  };

  const verifyPassword = (password: string, storedHash: string): boolean => {
    const parts = storedHash.split(":");
    if (parts.length !== 2) return false;
    const [salt, keyHex] = parts;
    const expected = Buffer.from(keyHex, "hex");
    const derived = crypto.scryptSync(password, salt, 64);
    if (expected.length !== derived.length) return false;
    return crypto.timingSafeEqual(expected, derived);
  };

  const signJwt = (userId: string, type: 'access' | 'refresh') => {
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(JSON.stringify({
      token_type: type,
      exp: Math.floor(Date.now() / 1000) + (type === 'access' ? 86400 : 86400 * 7),
      jti: crypto.randomUUID(),
      user_id: userId
    })).toString("base64url");
    const signingInput = `${header}.${payload}`;
    const signature = crypto.createHmac("sha256", JWT_SECRET).update(signingInput).digest("base64url");
    return `${signingInput}.${signature}`;
  };

  const verifyJwt = (token: string, expectedType?: 'access' | 'refresh'): { user_id: string; token_type: string } | null => {
    if (!token || blacklistedTokens.has(token)) return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const signingInput = `${headerB64}.${payloadB64}`;
    const expectedSig = crypto.createHmac("sha256", JWT_SECRET).update(signingInput).digest();
    let actualSig: Buffer;
    try {
      actualSig = Buffer.from(sigB64, "base64url");
    } catch {
      return null;
    }
    if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
      return null;
    }
    try {
      const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
      if (!payload?.user_id || !payload?.exp) return null;
      if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
      if (expectedType && payload.token_type !== expectedType) return null;
      return { user_id: String(payload.user_id), token_type: String(payload.token_type) };
    } catch {
      return null;
    }
  };

  const defaultDemoPassword = process.env.DEMO_USER_PASSWORD || "SkillHubZA2026!";
  const userCredentialsStore = new Map<string, string>([
    ["usr_thando_808", hashPassword(defaultDemoPassword)],
    ["usr_lerato_solar", hashPassword(defaultDemoPassword)],
  ]);

  const userProfilesStore = new Map<string, any>([
    [
      'usr_thando_808',
      {
        id: 'usr_thando_808',
        username: 'thando_dev',
        email: 'thando@skillhub.za',
        first_name: 'Thando',
        last_name: 'Mzobe',
        full_name: 'Thando Mzobe',
        title: 'Lead Full-Stack Engineer & Cloud Architect',
        bio: 'Full-stack software developer & youth tech mentor in Soweto.',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
        location: 'Soweto, Johannesburg',
        province: 'Gauteng',
        country: 'South Africa',
        skills: ['React', 'TypeScript', 'Python', 'Django'],
        is_creator: true,
        role: 'youth',
        seta_verified: true,
        verified: true,
        is_verified: true,
        badge: 'Top Contributor',
        rating: 4.95,
        hourly_rate: 65,
        availability: 'Available Now',
        years_of_experience: '5+ years',
        response_time: '< 1 hour',
        jobs_completed: 34,
        reviews_count: 38,
        business_name: 'Thando Cloud & Solar Tech',
        business_address: 'Braamfontein, Johannesburg',
        business_latitude: -26.2041,
        business_longitude: 28.0473,
        show_on_map: true
      }
    ],
    [
      'usr_lerato_solar',
      {
        id: 'usr_lerato_solar',
        username: 'lerato_solar',
        email: 'lerato@skillhub.za',
        first_name: 'Lerato',
        last_name: 'Khumalo',
        full_name: 'Lerato Khumalo',
        title: 'Certified Solar PV Installer',
        bio: 'Certified Solar PV installer & electrical apprentice in Durban.',
        avatar: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=200&auto=format&fit=crop&q=80',
        location: 'Durban, KwaZulu-Natal',
        province: 'KwaZulu-Natal',
        country: 'South Africa',
        skills: ['Solar PV Installation', 'EWSETA Certified'],
        is_creator: true,
        role: 'youth',
        seta_verified: true,
        verified: true,
        is_verified: true,
        badge: 'Artisan Pro',
        rating: 4.9,
        hourly_rate: 45,
        availability: 'Available Now',
        years_of_experience: '3+ years',
        response_time: '< 2 hours',
        jobs_completed: 19,
        reviews_count: 14,
        business_name: 'Lerato Solar Solutions',
        business_address: 'Florida Rd, Durban',
        business_latitude: -29.8587,
        business_longitude: 31.0218,
        show_on_map: true
      }
    ],
    [
      'usr_khaya_plumb',
      {
        id: 'usr_khaya_plumb',
        username: 'khaya_plumb',
        email: 'khaya@skillhub.za',
        first_name: 'Khaya',
        last_name: 'Ndlovu',
        full_name: 'Khaya Ndlovu',
        title: 'Master Plumber & Pipe Fitter',
        bio: 'Certified plumbing and solar geyser installation specialist in Soweto.',
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
        location: 'Soweto, Johannesburg',
        province: 'Gauteng',
        country: 'South Africa',
        skills: ['Plumbing & Piping', 'Solar Geysers'],
        is_creator: true,
        role: 'youth',
        seta_verified: true,
        verified: true,
        is_verified: true,
        badge: 'Verified Pro',
        rating: 4.88,
        hourly_rate: 40,
        availability: 'Available Now',
        years_of_experience: '4+ years',
        response_time: '< 1 hour',
        jobs_completed: 27,
        reviews_count: 22,
        business_name: 'Soweto Artisan Workshop',
        business_address: 'Vilakazi St, Soweto',
        business_latitude: -26.2678,
        business_longitude: 27.8585,
        show_on_map: true
      }
    ],
    [
      'usr_elena_design',
      {
        id: 'usr_elena_design',
        username: 'elena_design',
        email: 'elena@skillhub.za',
        first_name: 'Elena',
        last_name: 'Rostova',
        full_name: 'Elena Rostova',
        title: 'Product Designer & Brand Strategist',
        bio: 'Designing clean digital products for African tech startups.',
        avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&auto=format&fit=crop&q=80',
        location: 'Rosebank, Johannesburg',
        province: 'Gauteng',
        country: 'South Africa',
        skills: ['Brand & UI/UX Design', 'Figma'],
        is_creator: true,
        role: 'youth',
        seta_verified: false,
        verified: true,
        is_verified: true,
        badge: 'Top Rated',
        rating: 4.98,
        hourly_rate: 60,
        availability: 'Available Now',
        years_of_experience: '6+ years',
        response_time: '< 2 hours',
        jobs_completed: 41,
        reviews_count: 35,
        business_name: 'Creative Hub Studio',
        business_address: 'Rosebank, Johannesburg',
        business_latitude: -26.1458,
        business_longitude: 28.0444,
        show_on_map: true
      }
    ]
  ]);

  const extractBearerToken = (req: any): string => {
    const authHeader = req.headers.authorization || '';
    return authHeader.replace(/^Bearer\s+/i, '').trim();
  };

  const extractUserIdFromReq = (req: any): string | null => {
    const token = extractBearerToken(req);
    const verified = verifyJwt(token, 'access');
    return verified ? verified.user_id : null;
  };

  const getOptionalAuthUser = (req: any): any | null => {
    const userId = extractUserIdFromReq(req);
    if (!userId) return null;
    return userProfilesStore.get(userId) || null;
  };

  const requireAuth = (req: any, res: any): any | null => {
    const user = getOptionalAuthUser(req);
    if (!user) {
      res.status(401).json({ detail: "Authentication credentials were not provided." });
      return null;
    }
    return user;
  };

  const isSafeMediaUrl = (raw: unknown): boolean => {
    if (raw === null || raw === undefined) return true;
    const cleaned = String(raw).trim();
    if (!cleaned) return true;
    const lower = cleaned.toLowerCase();
    return (
      lower.startsWith("https://") ||
      lower.startsWith("http://") ||
      lower.startsWith("/media/") ||
      lower.startsWith("/api/media/")
    );
  };

  const toAuthorSummary = (user: any) => ({
    id: user.id,
    username: user.username,
    first_name: user.first_name || '',
    last_name: user.last_name || '',
    full_name: user.full_name || user.username,
    bio: user.bio || '',
    avatar: user.avatar || null,
    location: user.location || '',
    province: user.province || 'Gauteng',
    skills: Array.isArray(user.skills) ? user.skills : [],
    is_creator: Boolean(user.is_creator),
    role: user.role || 'youth',
    seta_verified: Boolean(user.seta_verified),
    verified: Boolean(user.verified),
    badge: user.badge || '',
    rating: user.rating || 0,
    hourly_rate: user.hourly_rate ?? null,
    badges: user.verified ? ['Verified Pro'] : [],
  });

  const handleTokenObtain = (req: any, res: any) => {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({
        detail: "Username and password are required."
      });
    }

    const normalized = String(username).trim().toLowerCase();
    const userObj = Array.from(userProfilesStore.values()).find(
      (u) => u.username?.toLowerCase() === normalized || u.email?.toLowerCase() === normalized
    );

    if (!userObj) {
      return res.status(401).json({
        detail: "No active account found with the given credentials"
      });
    }

    const storedHash = userCredentialsStore.get(userObj.id);
    if (!storedHash || !verifyPassword(String(password), storedHash)) {
      return res.status(401).json({
        detail: "No active account found with the given credentials"
      });
    }

    res.json({
      access: signJwt(userObj.id, 'access'),
      refresh: signJwt(userObj.id, 'refresh'),
      user: userObj
    });
  };

  app.post("/api/token/", handleTokenObtain);
  app.post("/api/token", handleTokenObtain);

  // User Registration Endpoint
  const handleRegister = (req: any, res: any) => {
    const { 
      username, 
      email, 
      full_name, 
      first_name: reqFirstName,
      last_name: reqLastName,
      role = "youth", 
      password, 
      confirm_password,
      password2: reqPassword2,
      date_of_birth
    } = req.body || {};

    const confirmationPassword = confirm_password || reqPassword2;

    if (!username || !email || !password) {
      return res.status(400).json({ detail: "Please provide username, email, and password." });
    }
    if (!confirmationPassword) {
      return res.status(400).json({ confirm_password: ["Password confirmation is required."] });
    }
    if (password !== confirmationPassword) {
      return res.status(400).json({ confirm_password: ["Passwords do not match."] });
    }

    const cleanUsername = String(username).trim();
    const cleanEmail = String(email).trim().toLowerCase();

    const duplicateUsername = Array.from(userProfilesStore.values()).some(
      (u) => u.username?.toLowerCase() === cleanUsername.toLowerCase()
    );
    if (duplicateUsername) {
      return res.status(400).json({ username: ["A user with this username already exists."] });
    }

    const duplicateEmail = Array.from(userProfilesStore.values()).some(
      (u) => u.email?.toLowerCase() === cleanEmail
    );
    if (duplicateEmail) {
      return res.status(400).json({ email: ["A user with this email address already exists."] });
    }

    const userId = `usr_${cleanUsername.toLowerCase().replace(/[^a-z0-9_]+/g, '_')}`;
    let firstName = reqFirstName;
    let lastName = reqLastName;
    if (!firstName && !lastName) {
      const nameParts = (full_name || cleanUsername).trim().split(' ');
      firstName = nameParts[0] || cleanUsername;
      lastName = nameParts.slice(1).join(' ') || '';
    }

    const resolvedFullName = full_name?.trim() || `${firstName} ${lastName}`.trim() || cleanUsername;
    const registeredUser = {
      id: userId,
      username: cleanUsername,
      email: cleanEmail,
      first_name: firstName,
      last_name: lastName,
      full_name: resolvedFullName,
      name: resolvedFullName,
      date_of_birth: date_of_birth || null,
      title: "",
      bio: "",
      avatar: null,
      location: "",
      province: "Gauteng",
      country: "",
      skills: [],
      is_creator: false,
      role: role,
      seta_verified: false,
      verified: false,
      is_verified: false,
      badge: "",
      rating: 0,
      hourly_rate: null,
      availability: "Available Now",
      years_of_experience: "",
      response_time: "",
      jobs_completed: 0,
      reviews_count: 0
    };

    userProfilesStore.set(userId, registeredUser);
    userCredentialsStore.set(userId, hashPassword(String(password)));

    res.status(201).json({
      access: signJwt(userId, 'access'),
      refresh: signJwt(userId, 'refresh'),
      user: registeredUser,
      detail: "Account registered successfully."
    });
  };

  app.post("/api/auth/register", handleRegister);
  app.post("/api/auth/register/", handleRegister);

  // Logout Endpoints
  const handleLogoutEndpoint = (req: any, res: any) => {
    const accessToken = extractBearerToken(req);
    const refreshToken = req.body?.refresh;
    if (accessToken) blacklistedTokens.add(accessToken);
    if (refreshToken) blacklistedTokens.add(String(refreshToken));
    res.json({ detail: "Successfully logged out and token blacklisted." });
  };
  app.post("/api/token/logout", handleLogoutEndpoint);
  app.post("/api/token/logout/", handleLogoutEndpoint);
  app.post("/api/auth/logout", handleLogoutEndpoint);
  app.post("/api/auth/logout/", handleLogoutEndpoint);

  // POPIA Endpoints
  const handleDataExport = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    res.json({
      popia_statement: "Official Data Dossier under POPIA Section 23",
      exported_at: new Date().toISOString(),
      user: authUser
    });
  };
  app.get("/api/users/data-export", handleDataExport);
  app.get("/api/users/data-export/", handleDataExport);

  const handleDeleteAccount = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    userProfilesStore.delete(authUser.id);
    userCredentialsStore.delete(authUser.id);
    const accessToken = extractBearerToken(req);
    if (accessToken) blacklistedTokens.add(accessToken);
    res.json({ detail: "Account and personal data successfully deleted under POPIA Section 24." });
  };
  app.post("/api/users/delete-account", handleDeleteAccount);
  app.post("/api/users/delete-account/", handleDeleteAccount);

  const handleBusinessLocation = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    if (req.method === 'GET') {
      return res.json({
        business_name: authUser.business_name || '',
        business_address: authUser.business_address || '',
        business_latitude: authUser.business_latitude ?? null,
        business_longitude: authUser.business_longitude ?? null,
        show_on_map: Boolean(authUser.show_on_map),
      });
    }
    const body = req.body || {};
    let parsedLat: number | null | undefined = undefined;
    let parsedLng: number | null | undefined = undefined;

    if (body.business_latitude !== undefined) {
      if (body.business_latitude === null || body.business_latitude === '') {
        parsedLat = null;
      } else {
        const n = Number(body.business_latitude);
        if (!Number.isFinite(n) || n < -90 || n > 90) {
          return res.status(400).json({ business_latitude: ["business_latitude must be between -90 and 90."] });
        }
        parsedLat = Number(n.toFixed(6));
      }
    }

    if (body.business_longitude !== undefined) {
      if (body.business_longitude === null || body.business_longitude === '') {
        parsedLng = null;
      } else {
        const n = Number(body.business_longitude);
        if (!Number.isFinite(n) || n < -180 || n > 180) {
          return res.status(400).json({ business_longitude: ["business_longitude must be between -180 and 180."] });
        }
        parsedLng = Number(n.toFixed(6));
      }
    }

    const updated = {
      ...authUser,
      ...(typeof body.business_name === 'string' ? { business_name: body.business_name.trim() } : {}),
      ...(typeof body.business_address === 'string' ? { business_address: body.business_address.trim() } : {}),
      ...(parsedLat !== undefined ? { business_latitude: parsedLat } : {}),
      ...(parsedLng !== undefined ? { business_longitude: parsedLng } : {}),
      ...(body.show_on_map !== undefined ? { show_on_map: Boolean(body.show_on_map) } : {}),
    };
    userProfilesStore.set(authUser.id, updated);
    res.json({
      status: "success",
      message: "Business location settings updated successfully.",
      data: {
        business_name: updated.business_name || '',
        business_address: updated.business_address || '',
        business_latitude: updated.business_latitude ?? null,
        business_longitude: updated.business_longitude ?? null,
        show_on_map: Boolean(updated.show_on_map),
      }
    });
  };
  app.get(["/api/users/business-location", "/api/users/business-location/"], handleBusinessLocation);
  app.put(["/api/users/business-location", "/api/users/business-location/"], handleBusinessLocation);
  app.patch(["/api/users/business-location", "/api/users/business-location/"], handleBusinessLocation);

  const handleTokenRefresh = (req: any, res: any) => {
    const { refresh } = req.body || {};
    if (!refresh) {
      return res.status(400).json({ detail: "Refresh token is required." });
    }
    const verified = verifyJwt(String(refresh), 'refresh');
    if (!verified || !userProfilesStore.has(verified.user_id)) {
      return res.status(401).json({ detail: "Token is invalid or expired" });
    }
    res.json({
      access: signJwt(verified.user_id, 'access')
    });
  };

  app.post("/api/token/refresh/", handleTokenRefresh);
  app.post("/api/token/refresh", handleTokenRefresh);

  const handleUserMe = (req: any, res: any) => {
    const existing = requireAuth(req, res);
    if (!existing) return;
    res.json({ ...existing, name: existing.full_name || existing.name || existing.username });
  };

  const handleUpdateUserMe = (req: any, res: any) => {
    const userId = extractUserIdFromReq(req);
    if (!userId) {
      return res.status(401).json({ detail: "Authentication credentials were not provided." });
    }

    const uname = userId.replace(/^usr_/, '');
    const current = userProfilesStore.get(userId) || {
      id: userId,
      username: uname,
      email: '',
      first_name: '',
      last_name: '',
      full_name: uname,
      name: uname,
      title: '',
      bio: '',
      avatar: null,
      location: '',
      province: 'Gauteng',
      country: '',
      skills: [],
      is_creator: false,
      role: 'youth',
      seta_verified: false,
      verified: false,
      is_verified: false,
      badge: '',
      rating: 0,
      hourly_rate: null,
      availability: 'Available Now',
      years_of_experience: '',
      response_time: '',
      jobs_completed: 0,
      reviews_count: 0
    };

    const body = req.body || {};
    const updated = { ...current };

    if (typeof body.full_name === 'string' || typeof body.name === 'string') {
      const rawName = (body.full_name ?? body.name).trim();
      const parts = rawName.split(/\s+/);
      updated.first_name = parts[0] || '';
      updated.last_name = parts.slice(1).join(' ');
      updated.full_name = rawName || updated.username;
      updated.name = updated.full_name;
    }
    if (typeof body.first_name === 'string') {
      updated.first_name = body.first_name.trim();
      updated.full_name = `${updated.first_name} ${updated.last_name || ''}`.trim() || updated.username;
      updated.name = updated.full_name;
    }
    if (typeof body.last_name === 'string') {
      updated.last_name = body.last_name.trim();
      updated.full_name = `${updated.first_name || ''} ${updated.last_name}`.trim() || updated.username;
      updated.name = updated.full_name;
    }
    if (typeof body.title === 'string') updated.title = body.title.trim();
    if (typeof body.bio === 'string') updated.bio = body.bio.trim();
    if (typeof body.location === 'string') updated.location = body.location.trim();
    if (typeof body.province === 'string') updated.province = body.province.trim();
    if (typeof body.country === 'string') updated.country = body.country.trim();
    if (typeof body.availability === 'string') updated.availability = body.availability.trim();
    if (typeof body.years_of_experience === 'string') updated.years_of_experience = body.years_of_experience.trim();
    if (typeof body.response_time === 'string') updated.response_time = body.response_time.trim();

    if (body.hourly_rate === null || body.hourly_rate === '') {
      updated.hourly_rate = null;
    } else if (body.hourly_rate !== undefined) {
      const parsedRate = Number(body.hourly_rate);
      if (Number.isNaN(parsedRate) || parsedRate < 0) {
        return res.status(400).json({ hourly_rate: ["Hourly rate must be a non-negative number."] });
      }
      updated.hourly_rate = parsedRate;
    }

    if (Array.isArray(body.skills)) {
      updated.skills = body.skills
        .map((s: any) => String(s).trim())
        .filter(Boolean)
        .slice(0, 30);
    }

    const rawAvatar = body.avatar_url !== undefined ? body.avatar_url : (typeof body.avatar === 'string' || body.avatar === null ? body.avatar : undefined);
    if (rawAvatar !== undefined) {
      if (rawAvatar === null || String(rawAvatar).trim() === '') {
        updated.avatar = null;
        updated.avatar_url = '';
      } else {
        const cleanedAvatar = String(rawAvatar).trim();
        if (!isSafeMediaUrl(cleanedAvatar)) {
          return res.status(400).json({ avatar_url: ["Media URL must start with https://, http://, /media/, or /api/media/."] });
        }
        updated.avatar = cleanedAvatar;
        updated.avatar_url = cleanedAvatar;
      }
    }

    userProfilesStore.set(userId, updated);
    res.json(updated);
  };

  app.get("/api/users/me/", handleUserMe);
  app.get("/api/users/me", handleUserMe);
  app.patch("/api/users/me/", handleUpdateUserMe);
  app.patch("/api/users/me", handleUpdateUserMe);
  app.put("/api/users/me/", handleUpdateUserMe);
  app.put("/api/users/me", handleUpdateUserMe);

  // DRF Users Endpoint with django-filter simulation
  const handleGetUsers = (req: any, res: any) => {
    const { 
      search, 
      category, 
      location, 
      is_creator, 
      rating__gte, 
      rating, 
      hourly_rate__gte, 
      hourly_rate__lte 
    } = req.query || {};

    let users = [
      {
        id: "usr_thando_808",
        username: "thando_dev",
        first_name: "Thando",
        last_name: "Mzobe",
        full_name: "Thando Mzobe",
        bio: "Full-stack software developer & cloud systems engineer.",
        avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80",
        location: "Johannesburg, South Africa",
        country: "South Africa",
        province: "Gauteng",
        skills: ["React", "TypeScript", "Node.js", "Python", "Django", "PostgreSQL"],
        is_creator: true,
        role: "youth",
        seta_verified: true,
        verified: true,
        rating: 4.95,
        hourly_rate: 65.0,
        badge: "Top Rated Professional"
      },
      {
        id: "usr_sarah",
        username: "sarah_chen",
        first_name: "Sarah",
        last_name: "Chen",
        full_name: "Sarah Chen",
        bio: "Lead FullStack Engineer specializing in high-concurrency cloud systems.",
        avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=400&auto=format&fit=crop&q=80",
        location: "London, UK",
        country: "United Kingdom",
        province: "Greater London",
        skills: ["React", "TypeScript", "Node.js", "GraphQL", "Docker"],
        is_creator: true,
        role: "mentor",
        seta_verified: true,
        verified: true,
        rating: 4.98,
        hourly_rate: 75.0,
        badge: "Top Rated Pro"
      },
      {
        id: "usr_elena",
        username: "elena_design",
        first_name: "Elena",
        last_name: "Rostova",
        full_name: "Elena Rostova",
        bio: "Senior Brand & UI/UX Designer in Berlin, Germany.",
        avatar: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=400&auto=format&fit=crop&q=80",
        location: "Berlin, Germany",
        country: "Germany",
        province: "Berlin",
        skills: ["Brand Identity", "Figma", "UI/UX", "Design Systems"],
        is_creator: true,
        role: "mentor",
        seta_verified: true,
        verified: true,
        rating: 4.97,
        hourly_rate: 70.0,
        badge: "Top Rated Pro"
      },
      {
        id: "usr_michael",
        username: "michael_botha",
        first_name: "Michael",
        last_name: "Botha",
        full_name: "Michael Botha",
        bio: "Smart Home & Commercial Solar PV Specialist.",
        avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&auto=format&fit=crop&q=80",
        location: "Toronto, Canada",
        country: "Canada",
        province: "Ontario",
        skills: ["Solar PV", "Smart Home", "Energy Storage", "Electrical"],
        is_creator: true,
        role: "mentor",
        seta_verified: true,
        verified: true,
        rating: 4.95,
        hourly_rate: 85.0,
        badge: "Artisan Pro"
      },
      {
        id: "usr_amara",
        username: "amara_ai",
        first_name: "Amara",
        last_name: "Okafor",
        full_name: "Amara Okafor",
        bio: "AI Engineer & PyTorch/LLM fine-tuning specialist.",
        avatar: "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=400&auto=format&fit=crop&q=80",
        location: "Lagos, Nigeria",
        country: "Nigeria",
        province: "Lagos",
        skills: ["AI & Data Science", "Python", "PyTorch", "LLM", "NLP"],
        is_creator: true,
        role: "youth",
        seta_verified: true,
        verified: true,
        rating: 4.89,
        hourly_rate: 60.0,
        badge: "AI Specialist"
      }
    ];

    if (search) {
      const q = String(search).toLowerCase();
      users = users.filter(u => 
        u.username.toLowerCase().includes(q) ||
        u.full_name.toLowerCase().includes(q) ||
        u.bio.toLowerCase().includes(q) ||
        u.skills.some(s => s.toLowerCase().includes(q))
      );
    }

    if (category) {
      const cat = String(category).toLowerCase();
      users = users.filter(u => 
        u.skills.some(s => s.toLowerCase().includes(cat)) ||
        u.bio.toLowerCase().includes(cat)
      );
    }

    if (location) {
      const loc = String(location).toLowerCase();
      users = users.filter(u => 
        u.location.toLowerCase().includes(loc) ||
        u.country.toLowerCase().includes(loc)
      );
    }

    if (is_creator !== undefined) {
      const isC = String(is_creator).toLowerCase() === 'true';
      users = users.filter(u => u.is_creator === isC);
    }

    const minR = parseFloat(rating__gte || rating);
    if (!isNaN(minR)) {
      users = users.filter(u => u.rating >= minR);
    }

    const minP = parseFloat(hourly_rate__gte);
    if (!isNaN(minP)) {
      users = users.filter(u => u.hourly_rate >= minP);
    }

    const maxP = parseFloat(hourly_rate__lte);
    if (!isNaN(maxP)) {
      users = users.filter(u => u.hourly_rate <= maxP);
    }

    res.json({
      count: users.length,
      next: null,
      previous: null,
      results: users
    });
  };

  app.get("/api/users", handleGetUsers);
  app.get("/api/users/", handleGetUsers);

  // Track per-user post likes & event RSVPs
  const postLikesStore = new Map<string, Set<string>>([
    ["post_2", new Set(["usr_thando_808"])],
  ]);
  const eventAttendeesStore = new Map<string, Set<string>>([
    ["evt_1", new Set(["usr_thando_808"])],
  ]);

  // DRF Posts Endpoint (supports category/search filtering + cursor pagination + per-user is_liked)
  const handleGetPosts = (req: any, res: any) => {
    const authUser = getOptionalAuthUser(req);
    const { category, search, cursor, page_size } = req.query || {};
    let filtered = dbPosts.map((p) => {
      const likedSet = postLikesStore.get(p.id);
      const baseLikes = likedSet ? Math.max(p.likes_count, likedSet.size) : p.likes_count;
      return {
        ...p,
        likes_count: baseLikes,
        is_liked: authUser ? Boolean(likedSet?.has(authUser.id)) : false,
      };
    });

    if (category && String(category).toLowerCase() !== "all") {
      const cat = String(category).toLowerCase();
      filtered = filtered.filter((p) => (p.category || "").toLowerCase() === cat);
    }
    if (search) {
      const q = String(search).toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.content.toLowerCase().includes(q) ||
          (p.category || "").toLowerCase().includes(q) ||
          (p.author?.username || "").toLowerCase().includes(q)
      );
    }

    const limit = Math.min(Math.max(parseInt(String(page_size || "20"), 10) || 20, 1), 50);
    let offset = 0;
    if (cursor) {
      try {
        const decodedOffset = parseInt(Buffer.from(String(cursor), "base64url").toString("utf8"), 10);
        if (!Number.isNaN(decodedOffset) && decodedOffset >= 0) offset = decodedOffset;
      } catch {
        offset = 0;
      }
    }

    const pageItems = filtered.slice(offset, offset + limit);
    const nextCursor = offset + limit < filtered.length ? Buffer.from(String(offset + limit)).toString("base64url") : null;
    const prevCursor = offset > 0 ? Buffer.from(String(Math.max(0, offset - limit))).toString("base64url") : null;

    res.json({
      count: filtered.length,
      next: nextCursor ? `/api/posts/?cursor=${nextCursor}&page_size=${limit}` : null,
      previous: prevCursor ? `/api/posts/?cursor=${prevCursor}&page_size=${limit}` : null,
      results: pageItems
    });
  };
  app.get("/api/posts", handleGetPosts);
  app.get("/api/posts/", handleGetPosts);

  const handleCreatePost = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;

    const { content, media_url, video_url, media_type, category = "General", hashtags = [] } = req.body || {};
    if (!content || !String(content).trim()) {
      return res.status(400).json({ content: ["This field may not be blank."] });
    }
    if (!isSafeMediaUrl(media_url) || !isSafeMediaUrl(video_url)) {
      return res.status(400).json({ detail: "Media URL must start with https://, http://, /media/, or /api/media/." });
    }

    const cleanMediaUrl = media_url ? String(media_url).trim() : null;
    const cleanVideoUrl = video_url ? String(video_url).trim() : null;
    const resolvedType = cleanVideoUrl ? "video" : cleanMediaUrl ? "image" : (media_type || "text");

    const newPost = {
      id: `post_${Date.now()}`,
      author: toAuthorSummary(authUser),
      content: String(content).trim(),
      media_type: resolvedType,
      media_url: cleanMediaUrl,
      video_url: cleanVideoUrl,
      category,
      hashtags: Array.isArray(hashtags) ? hashtags : (typeof hashtags === 'string' ? hashtags.split(',').map((s: string) => s.trim()).filter(Boolean) : []),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      likes_count: 0,
      comments_count: 0,
      is_liked: false,
      comments: []
    };

    dbPosts.unshift(newPost);
    res.status(201).json(newPost);
  };
  app.post("/api/posts", handleCreatePost);
  app.post("/api/posts/", handleCreatePost);

  const handleDeletePost = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const { id } = req.params;
    const idx = dbPosts.findIndex((p) => p.id === id);
    if (idx === -1) {
      return res.status(404).json({ detail: "Not found." });
    }
    if (dbPosts[idx].author?.id !== authUser.id) {
      return res.status(403).json({ detail: "You do not have permission to delete this post." });
    }
    dbPosts.splice(idx, 1);
    postLikesStore.delete(id);
    return res.status(204).send();
  };
  app.delete("/api/posts/:id", handleDeletePost);
  app.delete("/api/posts/:id/", handleDeletePost);

  // DRF Post Like / Toggle Like Action (Supports both /toggle_like/ and /like/)
  const handleToggleLike = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;

    const { id } = req.params;
    const post = dbPosts.find(p => p.id === id);
    if (!post) {
      return res.status(404).json({ detail: "Not found." });
    }

    let likedSet = postLikesStore.get(post.id);
    if (!likedSet) {
      likedSet = new Set<string>();
      postLikesStore.set(post.id, likedSet);
    }

    let isLiked: boolean;
    if (likedSet.has(authUser.id)) {
      likedSet.delete(authUser.id);
      post.likes_count = Math.max(0, post.likes_count - 1);
      isLiked = false;
    } else {
      likedSet.add(authUser.id);
      post.likes_count += 1;
      isLiked = true;
    }

    res.json({
      status: "success",
      is_liked: isLiked,
      likes_count: post.likes_count
    });
  };
  app.post("/api/posts/:id/like", handleToggleLike);
  app.post("/api/posts/:id/like/", handleToggleLike);
  app.post("/api/posts/:id/toggle_like", handleToggleLike);
  app.post("/api/posts/:id/toggle_like/", handleToggleLike);

  // DRF Post Comments
  const handleGetComments = (req: any, res: any) => {
    const { id } = req.params;
    const post = dbPosts.find(p => p.id === id);
    if (!post) {
      return res.status(404).json({ detail: "Not found." });
    }
    res.json(post.comments || []);
  };
  app.get("/api/posts/:id/comments", handleGetComments);
  app.get("/api/posts/:id/comments/", handleGetComments);

  const handleCreateComment = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;

    const { id } = req.params;
    const post = dbPosts.find(p => p.id === id);
    if (!post) {
      return res.status(404).json({ detail: "Not found." });
    }

    const { content } = req.body || {};
    if (!content || !String(content).trim()) {
      return res.status(400).json({ content: ["This field may not be blank."] });
    }

    const newComment = {
      id: `cmt_${Date.now()}`,
      author: {
        id: authUser.id,
        username: authUser.username,
        full_name: authUser.full_name || authUser.username,
        avatar: authUser.avatar || null,
      },
      content: String(content).trim(),
      created_at: new Date().toISOString()
    };

    post.comments.push(newComment);
    post.comments_count = post.comments.length;
    res.status(201).json(newComment);
  };
  app.post("/api/posts/:id/comments", handleCreateComment);
  app.post("/api/posts/:id/comments/", handleCreateComment);

  // DRF Events Endpoint
  const handleGetEvents = (req: any, res: any) => {
    const authUser = getOptionalAuthUser(req);
    const results = dbEvents.map((e) => {
      const attendees = eventAttendeesStore.get(e.id);
      return {
        ...e,
        is_attending: authUser ? Boolean(attendees?.has(authUser.id)) : false,
      };
    });
    res.json({
      count: results.length,
      next: null,
      previous: null,
      results
    });
  };
  app.get(["/api/events", "/api/events/"], handleGetEvents);

  const handleEventRsvp = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;

    const { id } = req.params;
    const event = dbEvents.find(e => e.id === id);
    if (!event) {
      return res.status(404).json({ detail: "Not found." });
    }
    let attendees = eventAttendeesStore.get(event.id);
    if (!attendees) {
      attendees = new Set<string>();
      eventAttendeesStore.set(event.id, attendees);
    }
    let isAttending: boolean;
    if (attendees.has(authUser.id)) {
      attendees.delete(authUser.id);
      event.attendees_count = Math.max(0, event.attendees_count - 1);
      isAttending = false;
    } else {
      attendees.add(authUser.id);
      event.attendees_count += 1;
      isAttending = true;
    }
    res.json({
      status: "success",
      is_attending: isAttending,
      attendees_count: event.attendees_count
    });
  };
  app.post(["/api/events/:id/rsvp", "/api/events/:id/rsvp/"], handleEventRsvp);

  // Haversine Great-Circle Distance Helper (km)
  const haversineDistanceKm = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
    const R = 6371;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  };

  const parseGeoQuery = (req: any, defaultRadiusKm = 35): { lat: number | null; lng: number | null; radiusKm: number; error?: string } => {
    const rawLat = req.query.lat;
    const rawLng = req.query.lng;
    const rawRadius = req.query.radius_km;

    const hasLat = rawLat !== undefined && String(rawLat).trim() !== '';
    const hasLng = rawLng !== undefined && String(rawLng).trim() !== '';
    if (hasLat !== hasLng) {
      return { lat: null, lng: null, radiusKm: defaultRadiusKm, error: 'Both lat and lng query parameters must be provided together.' };
    }

    let radiusKm = defaultRadiusKm;
    if (rawRadius !== undefined && String(rawRadius).trim() !== '') {
      const parsed = Number(rawRadius);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 5000) {
        return { lat: null, lng: null, radiusKm: defaultRadiusKm, error: 'radius_km must be a valid number between 0 and 5000 km.' };
      }
      radiusKm = parsed;
    }

    if (!hasLat) {
      return { lat: null, lng: null, radiusKm };
    }

    const lat = Number(rawLat);
    const lng = Number(rawLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return { lat: null, lng: null, radiusKm, error: 'lat and lng must be valid decimal coordinates.' };
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return { lat: null, lng: null, radiusKm, error: 'Coordinates out of range: lat in [-90, 90], lng in [-180, 180].' };
    }

    return { lat, lng, radiusKm };
  };

  const listServicesHandler = (req: any, res: any, requireCenter = false) => {
    const geo = parseGeoQuery(req, 35);
    if (geo.error) {
      return res.status(400).json({ detail: geo.error });
    }
    if (requireCenter && (geo.lat === null || geo.lng === null)) {
      return res.status(400).json({ detail: 'Query parameters lat and lng are required for nearby service search.' });
    }

    const category = String(req.query.category || '').trim();
    const search = String(req.query.search || '').trim().toLowerCase();

    let items = dbServices
      .filter((svc) => {
        if (category && category !== 'all' && svc.category !== category) return false;
        if (search) {
          const hay = `${svc.title} ${svc.description} ${svc.location_name || ''} ${svc.provider?.full_name || ''}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map((svc) => {
        const owner = userProfilesStore.get(svc.provider?.id);
        const sLat = svc.latitude ?? (owner?.show_on_map ? owner.business_latitude : null);
        const sLng = svc.longitude ?? (owner?.show_on_map ? owner.business_longitude : null);
        let distance_km: number | null = null;
        if (geo.lat !== null && geo.lng !== null && sLat !== null && sLat !== undefined && sLng !== null && sLng !== undefined) {
          distance_km = Number(haversineDistanceKm(geo.lat, geo.lng, Number(sLat), Number(sLng)).toFixed(2));
        }
        return { ...svc, distance_km };
      });

    if (geo.lat !== null && geo.lng !== null) {
      items = items
        .filter((svc) => svc.distance_km !== null && svc.distance_km <= geo.radiusKm)
        .sort((a, b) => (a.distance_km ?? Infinity) - (b.distance_km ?? Infinity));
    }

    res.json({
      count: items.length,
      center: geo.lat !== null && geo.lng !== null ? { lat: geo.lat, lng: geo.lng } : null,
      radius_km: geo.lat !== null && geo.lng !== null ? geo.radiusKm : null,
      next: null,
      previous: null,
      results: items,
    });
  };

  // DRF Services Endpoint (list, create, and nearby radius search)
  app.get(["/api/services", "/api/services/"], (req, res) => listServicesHandler(req, res, false));
  app.get(["/api/services/nearby", "/api/services/nearby/"], (req, res) => listServicesHandler(req, res, true));

  app.post(["/api/services", "/api/services/"], (req, res) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;

    const body = req.body || {};
    const title = String(body.title || '').trim();
    const description = String(body.description || '').trim();
    const priceNum = Number(body.price ?? body.priceZar ?? 0);
    if (!title || !description) {
      return res.status(400).json({ detail: 'title and description are required.' });
    }
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      return res.status(400).json({ price: ['price must be a valid non-negative number.'] });
    }

    let lat: number | null = null;
    let lng: number | null = null;
    if (body.latitude !== undefined && body.latitude !== null && body.latitude !== '') {
      const n = Number(body.latitude);
      if (!Number.isFinite(n) || n < -90 || n > 90) {
        return res.status(400).json({ latitude: ['Latitude must be between -90 and 90 degrees.'] });
      }
      lat = Number(n.toFixed(6));
    }
    if (body.longitude !== undefined && body.longitude !== null && body.longitude !== '') {
      const n = Number(body.longitude);
      if (!Number.isFinite(n) || n < -180 || n > 180) {
        return res.status(400).json({ longitude: ['Longitude must be between -180 and 180 degrees.'] });
      }
      lng = Number(n.toFixed(6));
    }

    const newService = {
      id: `srv_${Date.now()}`,
      title,
      description,
      provider: {
        id: authUser.id,
        username: authUser.username,
        full_name: authUser.full_name || authUser.name || authUser.username,
        avatar: authUser.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
      },
      price: priceNum.toFixed(2),
      price_unit: String(body.price_unit || 'project'),
      category: String(body.category || 'web_dev'),
      image_url: body.image_url || 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=600&auto=format&fit=crop&q=80',
      phone: String(body.phone || authUser.phone || ''),
      deliverables: Array.isArray(body.deliverables) ? body.deliverables : [],
      verified_youth: Boolean(authUser.seta_verified || authUser.verified || true),
      location_name: String(body.location_name || authUser.location || ''),
      latitude: lat,
      longitude: lng,
      created_at: new Date().toISOString(),
    };

    dbServices.unshift(newService);
    res.status(201).json(newService);
  });

  // DRF Privacy-First Geo Radius Map Pins Endpoint
  app.get(["/api/map/pins", "/api/map/pins/"], (req, res) => {
    const geo = parseGeoQuery(req, 35);
    if (geo.error) {
      return res.status(400).json({ detail: geo.error });
    }

    const pinType = String(req.query.type || 'all').toLowerCase();
    const category = String(req.query.category || '').trim().toLowerCase();
    const results: any[] = [];

    // 1. Public Business User Pins (STRICTLY requires show_on_map === true)
    if (pinType === 'all' || pinType === 'businesses' || pinType === 'users') {
      for (const u of userProfilesStore.values()) {
        if (!u.show_on_map) continue;
        if (u.business_latitude === null || u.business_latitude === undefined) continue;
        if (u.business_longitude === null || u.business_longitude === undefined) continue;
        if (!u.business_name || !String(u.business_name).trim()) continue;

        const pinCat = (Array.isArray(u.skills) && u.skills.length > 0 ? u.skills[0] : null) || 'Services & Trades';
        if (category && category !== 'all' && !String(pinCat).toLowerCase().includes(category)) {
          continue;
        }

        const pLat = Number(u.business_latitude);
        const pLng = Number(u.business_longitude);
        let distance_km: number | null = null;
        if (geo.lat !== null && geo.lng !== null) {
          distance_km = Number(haversineDistanceKm(geo.lat, geo.lng, pLat, pLng).toFixed(2));
          if (distance_km > geo.radiusKm) continue;
        }

        results.push({
          id: u.id,
          pin_type: 'business',
          username: u.username,
          title: u.business_name,
          business_name: u.business_name,
          owner_name: u.full_name || u.name || u.username,
          business_latitude: pLat,
          business_longitude: pLng,
          address: u.business_address || '',
          category: pinCat,
          rating: Number(u.rating || 5.0),
          avatar: u.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
          distance_km,
          show_on_map: true,
        });
      }
    }

    // 2. Public Service Workshop Pins
    if (pinType === 'all' || pinType === 'services') {
      for (const svc of dbServices) {
        const owner = userProfilesStore.get(svc.provider?.id);
        const sLat = svc.latitude ?? (owner?.show_on_map ? owner.business_latitude : null);
        const sLng = svc.longitude ?? (owner?.show_on_map ? owner.business_longitude : null);
        if (sLat === null || sLat === undefined || sLng === null || sLng === undefined) continue;
        if (category && category !== 'all' && String(svc.category).toLowerCase() !== category) {
          continue;
        }

        const latNum = Number(sLat);
        const lngNum = Number(sLng);
        let distance_km: number | null = null;
        if (geo.lat !== null && geo.lng !== null) {
          distance_km = Number(haversineDistanceKm(geo.lat, geo.lng, latNum, lngNum).toFixed(2));
          if (distance_km > geo.radiusKm) continue;
        }

        results.push({
          id: `srv_${svc.id}`,
          service_id: svc.id,
          pin_type: 'service',
          username: svc.provider?.username || 'artisan',
          title: svc.title,
          business_name: `${svc.provider?.full_name || 'Artisan'} — Service`,
          owner_name: svc.provider?.full_name || svc.provider?.username || 'Artisan',
          business_latitude: latNum,
          business_longitude: lngNum,
          latitude: latNum,
          longitude: lngNum,
          address: svc.location_name || (owner?.show_on_map ? owner.business_address : ''),
          category: svc.category,
          price: Number(svc.price),
          price_unit: svc.price_unit,
          rating: Number(owner?.rating || 5.0),
          avatar: svc.provider?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
          distance_km,
          service: svc,
        });
      }
    }

    if (geo.lat !== null && geo.lng !== null) {
      results.sort((a, b) => (a.distance_km ?? Infinity) - (b.distance_km ?? Infinity));
    }

    res.json({
      count: results.length,
      center: geo.lat !== null && geo.lng !== null ? { lat: geo.lat, lng: geo.lng } : null,
      radius_km: geo.lat !== null && geo.lng !== null ? geo.radiusKm : null,
      next: null,
      previous: null,
      results,
    });
  });

  // DRF Reviews Endpoint
  let dbReviews = [
    {
      id: "rev_1",
      reviewer: { id: "usr_elena", username: "elena_design", full_name: "Elena Rostova", avatar: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&auto=format&fit=crop&q=80" },
      reviewee: "usr_thando_808",
      rating: 5.0,
      comment: "Thando was fantastic! Delivered the project ahead of schedule and communicated perfectly.",
      created_at: new Date(Date.now() - 86400000 * 3).toISOString()
    },
    {
      id: "rev_2",
      reviewer: { id: "usr_sarah", username: "sarah_chen", full_name: "Sarah Chen", avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80" },
      reviewee: "usr_thando_808",
      rating: 5.0,
      comment: "Exceptional engineer. We hired Thando to build a real-time event streaming pipeline and REST API.",
      created_at: new Date(Date.now() - 86400000 * 14).toISOString()
    }
  ];

  app.get("/api/reviews", (req, res) => {
    res.json({ count: dbReviews.length, results: dbReviews });
  });
  app.get("/api/reviews/", (req, res) => {
    res.json({ count: dbReviews.length, results: dbReviews });
  });

  app.post("/api/reviews", (req, res) => {
    const { reviewee, rating, comment } = req.body || {};
    const newRev = {
      id: `rev_${Date.now()}`,
      reviewer: { id: "usr_client", username: "client_user", full_name: "Verified Client", avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80" },
      reviewee: reviewee || "usr_thando_808",
      rating: parseFloat(rating) || 5.0,
      comment: comment || "",
      created_at: new Date().toISOString()
    };
    dbReviews.unshift(newRev);
    res.status(201).json(newRev);
  });
  app.post("/api/reviews/", (req, res) => {
    const { reviewee, rating, comment } = req.body || {};
    const newRev = {
      id: `rev_${Date.now()}`,
      reviewer: { id: "usr_client", username: "client_user", full_name: "Verified Client", avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80" },
      reviewee: reviewee || "usr_thando_808",
      rating: parseFloat(rating) || 5.0,
      comment: comment || "",
      created_at: new Date().toISOString()
    };
    dbReviews.unshift(newRev);
    res.status(201).json(newRev);
  });

  // DRF Portfolio Endpoint
  let dbPortfolio = [
    {
      id: "port_1",
      user: "usr_thando_808",
      title: "Fintech Analytics Platform",
      description: "A global multi-currency payment analytics dashboard with high-frequency charting, automated reconciliation, and dark-mode UI.",
      media_url: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&auto=format&fit=crop&q=80",
      created_at: new Date(Date.now() - 86400000 * 30).toISOString()
    }
  ];

  app.get("/api/portfolio", (req, res) => {
    res.json({ count: dbPortfolio.length, results: dbPortfolio });
  });
  app.get("/api/portfolio/", (req, res) => {
    res.json({ count: dbPortfolio.length, results: dbPortfolio });
  });

  app.post("/api/portfolio", (req, res) => {
    const { title, description, media_url } = req.body || {};
    const newItem = {
      id: `port_${Date.now()}`,
      user: "usr_thando_808",
      title: title || "New Project",
      description: description || "",
      media_url: media_url || "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&auto=format&fit=crop&q=80",
      created_at: new Date().toISOString()
    };
    dbPortfolio.unshift(newItem);
    res.status(201).json(newItem);
  });
  app.post("/api/portfolio/", (req, res) => {
    const { title, description, media_url } = req.body || {};
    const newItem = {
      id: `port_${Date.now()}`,
      user: "usr_thando_808",
      title: title || "New Project",
      description: description || "",
      media_url: media_url || "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&auto=format&fit=crop&q=80",
      created_at: new Date().toISOString()
    };
    dbPortfolio.unshift(newItem);
    res.status(201).json(newItem);
  });

  // DRF External Course Discovery Endpoints
  let dbExternalCourses = [
    {
      id: "ext_crs_1",
      title: "Meta Front-End Developer Professional Certificate",
      provider_name: "Coursera",
      provider_logo_url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=120&auto=format&fit=crop&q=80",
      external_url: "https://www.coursera.org/professional-certificates/meta-front-end-developer",
      description: "Launch your career as a front-end developer. Build job-ready skills in React, JavaScript, HTML/CSS, UI/UX design, and Git version control from Meta engineers.",
      category: "Coding",
      skill_tags: ["React", "JavaScript", "HTML/CSS", "Git", "UI/UX"],
      course_type: "certification",
      price_type: "paid",
      price_amount: 49.0,
      duration: "1-3 months",
      level: "beginner",
      language: "English",
      region: "Global",
      rating: 4.8,
      reviews_count: 14820,
      enrolled_count: 184500,
      is_approved: true,
      is_flagged: false,
      banner_image_url: "https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=800&auto=format&fit=crop&q=80",
      created_at: "2026-01-15T10:00:00Z"
    },
    {
      id: "ext_crs_2",
      title: "CS50's Introduction to Computer Science",
      provider_name: "edX",
      provider_logo_url: "https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=120&auto=format&fit=crop&q=80",
      external_url: "https://www.edx.org/cs50",
      description: "An introduction to the intellectual enterprises of computer science and the art of programming. Covers algorithms, data structures, and web development.",
      category: "Coding",
      skill_tags: ["C", "Python", "SQL", "Algorithms", "Computer Science"],
      course_type: "course",
      price_type: "free",
      price_amount: 0,
      duration: "3+ months",
      level: "beginner",
      language: "English",
      region: "Global",
      rating: 4.95,
      reviews_count: 32400,
      enrolled_count: 4200000,
      is_approved: true,
      is_flagged: false,
      banner_image_url: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=80",
      created_at: "2026-01-18T14:30:00Z"
    },
    {
      id: "ext_netacad_1",
      title: "Cisco NetAcad: Cybersecurity Awareness Month & Defense Pathways",
      provider_name: "Cisco Networking Academy",
      provider_logo_url: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=120&auto=format&fit=crop&q=80",
      external_url: "http://nsmail.netacad.com/MDU5LVZGWi04MzQAAAGksP17m3azQKzNq4QmCg_irH9xXRrHCI04r_gcL_bTWsLM6UIHlCkWbtTXCfpQswbcZ5-YHfg=",
      description: "Special Cybersecurity Awareness Month official track by Cisco. Learn how to defend against modern digital threats, social engineering, ransomware, and vulnerabilities.",
      category: "Cybersecurity",
      skill_tags: ["Cybersecurity", "Threat Defense", "Network Security", "Ethical Hacking", "Cisco"],
      course_type: "certification",
      price_type: "free",
      price_amount: 0,
      duration: "4-6 weeks",
      level: "beginner",
      language: "English",
      region: "Global",
      rating: 4.93,
      reviews_count: 42100,
      enrolled_count: 850000,
      banner_image_url: "https://images.unsplash.com/photo-1563986768609-322da13575f3?w=800&auto=format&fit=crop&q=80",
      is_approved: true,
      is_flagged: false,
      created_at: "2026-03-22T08:00:00Z"
    },
    {
      id: "ext_netacad_2",
      title: "Cisco NetAcad: Networking Catalog & CCNA Certification Track",
      provider_name: "Cisco Networking Academy",
      provider_logo_url: "https://images.unsplash.com/photo-1544197150-b99a580bb7a8?w=120&auto=format&fit=crop&q=80",
      external_url: "https://www.netacad.com/catalogs/learn/networking?utm_medium=email&utm_source=marketo&utm_campaign=en_brand&utm_content=GLBL-Annc-FY27-CybersecurityAwarenessMonth&utm_team=demand_gen",
      description: "Industry-standard foundational and associate networking curriculum. Master routing, switching, wireless essentials, IP addressing, and enterprise network architecture.",
      category: "Coding",
      skill_tags: ["Networking", "CCNA", "Routing & Switching", "TCP/IP", "Subnetting", "Cisco IOS"],
      course_type: "certification",
      price_type: "free",
      price_amount: 0,
      duration: "1-3 months",
      level: "intermediate",
      language: "English",
      region: "Global",
      rating: 4.96,
      reviews_count: 89000,
      enrolled_count: 2100000,
      banner_image_url: "https://images.unsplash.com/photo-1544197150-b99a580bb7a8?w=800&auto=format&fit=crop&q=80",
      is_approved: true,
      is_flagged: false,
      created_at: "2026-03-22T08:30:00Z"
    }
  ];

  let dbSavedCourses: { [userId: string]: string[] } = {
    "usr_thando_808": ["ext_crs_1", "ext_crs_2"]
  };

  const handleGetCourses = (req: any, res: any) => {
    const { category, search, course_type, price_type } = req.query || {};
    let results = dbExternalCourses.filter(c => c.is_approved);

    if (category && category !== "all") {
      results = results.filter(c => c.category.toLowerCase() === String(category).toLowerCase());
    }
    if (course_type && course_type !== "all") {
      results = results.filter(c => c.course_type.toLowerCase() === String(course_type).toLowerCase());
    }
    if (price_type && price_type !== "all") {
      results = results.filter(c => c.price_type.toLowerCase() === String(price_type).toLowerCase());
    }
    if (search) {
      const q = String(search).toLowerCase();
      results = results.filter(c => 
        c.title.toLowerCase().includes(q) || 
        c.provider_name.toLowerCase().includes(q) ||
        c.skill_tags.some(t => t.toLowerCase().includes(q))
      );
    }

    res.json({ count: results.length, results });
  };

  app.get("/api/courses", handleGetCourses);
  app.get("/api/courses/", handleGetCourses);
  app.get("/api/external-courses", handleGetCourses);
  app.get("/api/external-courses/", handleGetCourses);

  const handleCreateCourse = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const { title, external_url } = req.body || {};
    if (!title || !external_url) {
      return res.status(400).json({ detail: "Both title and external_url are required." });
    }
    const newCourse = {
      id: `ext_crs_${Date.now()}`,
      ...req.body,
      submitted_by: authUser.id,
      is_approved: false, // Moderated by admin
      is_flagged: false,
      rating: 0,
      reviews_count: 0,
      enrolled_count: 0,
      created_at: new Date().toISOString()
    };
    dbExternalCourses.unshift(newCourse);
    res.status(201).json(newCourse);
  };
  app.post(["/api/courses", "/api/courses/"], handleCreateCourse);

  app.post(["/api/courses/:id/save", "/api/courses/:id/save/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const courseId = req.params.id;
    const course = dbExternalCourses.find(c => c.id === courseId);
    if (!course) {
      return res.status(404).json({ detail: "Course not found." });
    }
    const userId = authUser.id;
    if (!dbSavedCourses[userId]) dbSavedCourses[userId] = [];
    const list = dbSavedCourses[userId];
    const exists = list.includes(courseId);
    if (exists) {
      dbSavedCourses[userId] = list.filter(id => id !== courseId);
      res.json({ status: "unsaved", is_saved: false });
    } else {
      list.push(courseId);
      res.status(201).json({ status: "saved", is_saved: true });
    }
  });

  app.post(["/api/courses/:id/report", "/api/courses/:id/report/", "/api/courses/:id/report_link/"], (req: any, res: any) => {
    const course = dbExternalCourses.find(c => c.id === req.params.id);
    if (!course) {
      return res.status(404).json({ detail: "Course not found." });
    }
    course.is_flagged = true;
    res.json({ status: "flagged", message: "Report received for moderator inspection" });
  });

  // DRF Reels Endpoints (Portfolio & Skills Showcase)
  let dbReels = [
    {
      id: "reel_1",
      author: {
        id: "usr_sarah",
        username: "sarah_chen",
        full_name: "Sarah Chen",
        avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80",
        location: "London, UK 🇬🇧",
        rating: 4.98,
        verified: true,
        hourly_rate: 75.0,
        badges: ["Verified Pro", "Top Rated"]
      },
      caption: "Just deployed a full-stack e-commerce app for a UK client. Check out the dashboard! 🚀 #React #WebDev #TypeScript",
      video_url: "https://assets.mixkit.co/videos/preview/mixkit-software-developer-working-on-code-41315-large.mp4",
      audio_track: "Ambient Tech - Sarah Studio",
      category: "web_dev",
      skills: ["React", "TypeScript", "Node.js", "PostgreSQL"],
      is_portfolio_piece: true,
      views_count: 2450,
      likes_count: 428,
      comments_count: 38,
      shares_count: 54,
      is_liked: true,
      created_at: new Date(Date.now() - 86400000 * 2).toISOString()
    },
    {
      id: "reel_2",
      author: {
        id: "usr_elena",
        username: "elena_design",
        full_name: "Elena Rostova",
        avatar: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&auto=format&fit=crop&q=80",
        location: "Berlin, Germany 🇩🇪",
        rating: 4.97,
        verified: true,
        hourly_rate: 70.0,
        badges: ["Verified Pro", "Top Rated"]
      },
      caption: "Brand identity & dark-mode design system deliverable for a London FinTech startup. Figma tokens in action! 🎨 #Branding #Figma #UIUX",
      video_url: "https://assets.mixkit.co/videos/preview/mixkit-graphic-designer-working-on-a-digital-tablet-41586-large.mp4",
      audio_track: "Minimalist Beats - Elena Design",
      category: "design",
      skills: ["Figma", "UI/UX Design", "Design Systems", "Branding"],
      is_portfolio_piece: true,
      views_count: 3820,
      likes_count: 615,
      comments_count: 49,
      shares_count: 88,
      is_liked: false,
      created_at: new Date(Date.now() - 86400000 * 4).toISOString()
    },
    {
      id: "reel_3",
      author: {
        id: "usr_michael",
        username: "michael_botha",
        full_name: "Michael Botha",
        avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80",
        location: "Toronto, Canada 🇨🇦",
        rating: 4.95,
        verified: true,
        hourly_rate: 85.0,
        badges: ["Verified Pro", "Top Rated"]
      },
      caption: "Commissioning an 85kW commercial solar rooftop array with smart inverters and live telemetry. ☀️🔋 #SolarPV #CleanEnergy #Electrical",
      video_url: "https://assets.mixkit.co/videos/preview/mixkit-hands-of-a-carpenter-measuring-wood-41584-large.mp4",
      audio_track: "Trades & Innovations - Michael Botha",
      category: "trades",
      skills: ["Solar PV", "Smart Inverters", "Electrical", "CAD"],
      is_portfolio_piece: true,
      views_count: 1940,
      likes_count: 345,
      comments_count: 29,
      shares_count: 42,
      is_liked: false,
      created_at: new Date(Date.now() - 86400000 * 6).toISOString()
    }
  ];

  const handleGetReels = (req: any, res: any) => {
    let results = [...dbReels];
    const category = req.query.category;
    if (category && category !== 'for_you' && category !== 'trending') {
      const catNorm = String(category).toLowerCase().replace('-', '_');
      results = results.filter(r => r.category === catNorm);
    }
    res.json({
      count: results.length,
      next: null,
      previous: null,
      results
    });
  };

  app.get("/api/reels", handleGetReels);
  app.get("/api/reels/", handleGetReels);

  const handleCreateReel = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const { caption, video_url, category, skills, is_portfolio_piece, audio_track } = req.body || {};
    if (!video_url || !isSafeMediaUrl(video_url)) {
      return res.status(400).json({ video_url: ["A valid HTTP(S) or pre-signed media URL is required."] });
    }
    const newReel = {
      id: `reel_${Date.now()}`,
      author: toAuthorSummary(authUser),
      caption: caption || "",
      video_url,
      audio_track: audio_track || "Original Audio",
      category: category || "web_dev",
      skills: Array.isArray(skills) ? skills : (skills ? String(skills).split(",").map(s => s.trim()).filter(Boolean) : []),
      is_portfolio_piece: is_portfolio_piece !== undefined ? Boolean(is_portfolio_piece) : true,
      views_count: 0,
      likes_count: 0,
      comments_count: 0,
      shares_count: 0,
      is_liked: false,
      created_at: new Date().toISOString()
    };
    dbReels.unshift(newReel);
    res.status(201).json(newReel);
  };
  app.post(["/api/reels", "/api/reels/"], handleCreateReel);

  app.delete(["/api/reels/:id", "/api/reels/:id/"], (req, res) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const { id } = req.params;
    const idx = dbReels.findIndex(r => r.id === id);
    if (idx === -1) {
      return res.status(404).json({ detail: "Reel not found." });
    }
    if (dbReels[idx].author?.id !== authUser.id) {
      return res.status(403).json({ detail: "You do not have permission to delete this reel." });
    }
    dbReels.splice(idx, 1);
    return res.status(204).send();
  });

  // DRF Live Sessions & Masterclasses Endpoints
  let dbSessions = [
    {
      id: "session_live_1",
      title: "Solar Inverter Sizing & Load-Shedding Backup Blueprint",
      subtitle: "Live trade breakdown: sizing hybrid inverters, lithium battery bank calculations, and SANS CoC safety compliance.",
      description: "Join master solar technicians for an open workshop. We take real domestic and commercial blueprints, calculate peak surge vs continuous wattage, and discuss wiring safety standards.",
      category: "Trades",
      agenda: [
        "PV system sizing calculations & panel string voltage formulas",
        "Lithium LiFePO4 battery selection & C-rate discharge curves",
        "Load-shedding automated switchover and SANS wiring compliance",
        "Live Q&A: troubleshooting error codes on Deye & Sunsynk systems"
      ],
      host: {
        id: "usr_sbusiso_solar",
        username: "sbusiso_solar",
        full_name: "Sbusiso Dlamini",
        avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80",
        role: "Master Solar Technician & Installer",
        rating: 4.95,
        verified: true,
        is_top_rated: true
      },
      status: "live",
      speakers_count: 3,
      listeners_count: 64,
      duration: "60 mins",
      is_paid: false,
      price_amount: 0,
      price_currency: "$",
      created_at: new Date(Date.now() - 3600000).toISOString()
    },
    {
      id: "session_live_2",
      title: "From Junior Dev to $4,000/mo Remote Contracts: The Global Playbook",
      subtitle: "Proven tactics on landing international software clients from Africa, structuring contracts, and timezone management.",
      description: "An exclusive, paid intimate session breaking down cold outreach that converts, GitHub portfolio auditing, and payment protection with escrow.",
      category: "Tech",
      agenda: [
        "Positioning your GitHub and LinkedIn for US & European recruiters",
        "The 3-tier freelance proposal that beats low-ball bids",
        "Tax compliance, foreign currency accounts, and international wire handling",
        "Direct resume and portfolio teardown for 4 live participants"
      ],
      host: {
        id: "usr_thandiwe_dr",
        username: "thandiwe_tech",
        full_name: "Dr. Thandiwe Khumalo",
        avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80",
        role: "Engineering Director & Tech Career Coach",
        rating: 4.98,
        verified: true,
        is_top_rated: true
      },
      status: "live",
      speakers_count: 2,
      listeners_count: 118,
      duration: "75 mins",
      is_paid: true,
      price_amount: 25,
      price_currency: "$",
      created_at: new Date(Date.now() - 1800000).toISOString()
    }
  ];

  const handleGetSessions = (req: any, res: any) => {
    const { status, category, search } = req.query;
    let list = [...dbSessions];
    if (status) {
      list = list.filter(s => s.status === status);
    }
    if (category && category !== "All") {
      list = list.filter(s => s.category === category);
    }
    if (search) {
      const q = String(search).toLowerCase();
      list = list.filter(s => 
        s.title.toLowerCase().includes(q) || 
        s.host.full_name.toLowerCase().includes(q) ||
        (s.subtitle && s.subtitle.toLowerCase().includes(q))
      );
    }
    res.json(list);
  };
  app.get(["/api/sessions", "/api/sessions/"], handleGetSessions);

  const handleCreateSession = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const data = req.body || {};
    if (!data.title || !String(data.title).trim()) {
      return res.status(400).json({ title: ["This field may not be blank."] });
    }
    const newSession = {
      id: `session_${Date.now()}`,
      title: String(data.title).trim(),
      subtitle: data.subtitle || "",
      description: data.description || "",
      category: data.category || "Tech",
      agenda: data.agenda || ["Overview & Discussion"],
      host: {
        id: authUser.id,
        username: authUser.username,
        full_name: authUser.full_name || authUser.username,
        avatar: authUser.avatar || null,
        role: authUser.title || "Creator",
        rating: authUser.rating || 0,
        verified: Boolean(authUser.verified),
        is_top_rated: Boolean(authUser.rating >= 4.8 && authUser.reviews_count > 0)
      },
      status: data.status || "live",
      speakers_count: 1,
      listeners_count: data.status === "live" ? 1 : 0,
      duration: data.duration || "60 mins",
      is_paid: Boolean(data.is_paid),
      price_amount: data.price_amount || 0,
      price_currency: "$",
      created_at: new Date().toISOString()
    };
    dbSessions.unshift(newSession);
    res.status(201).json(newSession);
  };
  app.post(["/api/sessions", "/api/sessions/"], handleCreateSession);

  // DRF Chat Rooms & Messaging Endpoints (Bulletproof Channels & REST API)
  let dbRooms = [
    {
      id: "chat_sarah",
      name: "Sarah Molefe & Thando Mzobe",
      participants: [
        {
          id: "usr_sarah",
          username: "sarah_plumb",
          full_name: "Sarah Molefe",
          avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80",
          last_seen: new Date().toISOString()
        },
        {
          id: "usr_thando_808",
          username: "thando_dev",
          full_name: "Thando Mzobe",
          avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80",
          last_seen: new Date().toISOString()
        }
      ],
      created_at: new Date(Date.now() - 3600000 * 48).toISOString(),
      updated_at: new Date().toISOString()
    },
    {
      id: "chat_michael",
      name: "Michael Botha & Thando Mzobe",
      participants: [
        {
          id: "usr_michael",
          username: "michael_carpentry",
          full_name: "Michael Botha",
          avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80",
          last_seen: new Date(Date.now() - 3600000 * 2).toISOString()
        },
        {
          id: "usr_thando_808",
          username: "thando_dev",
          full_name: "Thando Mzobe",
          avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80",
          last_seen: new Date().toISOString()
        }
      ],
      created_at: new Date(Date.now() - 3600000 * 72).toISOString(),
      updated_at: new Date(Date.now() - 86400000).toISOString()
    },
    {
      id: "chat_john",
      name: "John Dlamini & Thando Mzobe",
      participants: [
        {
          id: "usr_john",
          username: "john_dlamini",
          full_name: "John Dlamini",
          avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&auto=format&fit=crop&q=80",
          last_seen: new Date().toISOString()
        },
        {
          id: "usr_thando_808",
          username: "thando_dev",
          full_name: "Thando Mzobe",
          avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80",
          last_seen: new Date().toISOString()
        }
      ],
      created_at: new Date(Date.now() - 3600000 * 96).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 5).toISOString()
    },
    {
      id: "chat_thando_lerato",
      name: "Lerato Khumalo & Thando Mzobe",
      participants: [
        {
          id: "usr_lerato_solar",
          username: "lerato_solar",
          full_name: "Lerato Khumalo",
          avatar: "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=200&auto=format&fit=crop&q=80",
          last_seen: new Date().toISOString()
        },
        {
          id: "usr_thando_808",
          username: "thando_dev",
          full_name: "Thando Mzobe",
          avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80",
          last_seen: new Date().toISOString()
        }
      ],
      created_at: new Date(Date.now() - 3600000 * 24).toISOString(),
      updated_at: new Date().toISOString()
    }
  ];

  let dbChatMessages: any[] = [
    // Pre-seeded messages for Sarah Molefe / Sarah Chen (chat_sarah)
    {
      id: "msg_s1",
      room_id: "chat_sarah",
      sender: {
        id: "usr_sarah",
        username: "sarah_plumb",
        full_name: "Sarah Molefe",
        avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80"
      },
      content: "Hi Thando! Saw your post about the community center renovation.",
      text: "Hi Thando! Saw your post about the community center renovation.",
      message_type: "text",
      delivery_status: "read",
      is_read: true,
      timestamp: new Date(Date.now() - 3600000 * 2).toISOString()
    },
    {
      id: "msg_s2",
      room_id: "chat_sarah",
      sender: {
        id: "usr_thando_808",
        username: "thando_dev",
        full_name: "Thando Mzobe",
        avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80"
      },
      content: "Hey Sarah! Yes, we need a certified plumber for the new kitchen unit.",
      text: "Hey Sarah! Yes, we need a certified plumber for the new kitchen unit.",
      message_type: "text",
      delivery_status: "read",
      is_read: true,
      timestamp: new Date(Date.now() - 3600000 * 1.5).toISOString()
    },
    {
      id: "msg_s3",
      room_id: "chat_sarah",
      sender: {
        id: "usr_sarah",
        username: "sarah_plumb",
        full_name: "Sarah Molefe",
        avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80"
      },
      content: "I can drop by tomorrow morning to inspect the pipe layout! 🔧",
      text: "I can drop by tomorrow morning to inspect the pipe layout! 🔧",
      message_type: "text",
      delivery_status: "read",
      is_read: true,
      timestamp: new Date(Date.now() - 3600000 * 1).toISOString()
    },
    // Michael Botha (chat_michael)
    {
      id: "msg_m1",
      room_id: "chat_michael",
      sender: {
        id: "usr_michael",
        username: "michael_carpentry",
        full_name: "Michael Botha",
        avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80"
      },
      content: "The custom oak table is ready for delivery!",
      text: "The custom oak table is ready for delivery!",
      message_type: "text",
      delivery_status: "read",
      is_read: true,
      timestamp: new Date(Date.now() - 86400000).toISOString()
    },
    // John Dlamini (chat_john)
    {
      id: "msg_j1",
      room_id: "chat_john",
      sender: {
        id: "usr_john",
        username: "john_dlamini",
        full_name: "John Dlamini",
        avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&auto=format&fit=crop&q=80"
      },
      content: "Are you attending the Mambisa fest this Thursday?",
      text: "Are you attending the Mambisa fest this Thursday?",
      message_type: "text",
      delivery_status: "read",
      is_read: true,
      timestamp: new Date(Date.now() - 86400000 * 2).toISOString()
    },
    // Lerato Khumalo (chat_thando_lerato)
    {
      id: "msg_init_1",
      room_id: "chat_thando_lerato",
      sender: {
        id: "usr_lerato_solar",
        username: "lerato_solar",
        full_name: "Lerato Khumalo",
        avatar: "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=200&auto=format&fit=crop&q=80"
      },
      content: "Saw your Django Channels setup! The WebSockets connect immediately.",
      text: "Saw your Django Channels setup! The WebSockets connect immediately.",
      message_type: "text",
      delivery_status: "read",
      is_read: true,
      timestamp: new Date(Date.now() - 3600000 * 3).toISOString()
    }
  ];

  const enrichRoom = (room: any, viewerId?: string) => {
    const roomMsgs = dbChatMessages
      .filter(m => m.room_id === room.id)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    const lastMsg = roomMsgs.length > 0 ? roomMsgs[roomMsgs.length - 1] : null;
    const unreadCount = roomMsgs.filter(
      m => !m.is_read && m.delivery_status !== 'read' && (!viewerId || m.sender?.id !== viewerId)
    ).length;
    return {
      ...room,
      last_message: lastMsg,
      unread_count: unreadCount,
      updated_at: lastMsg?.timestamp || room.updated_at,
    };
  };

  app.get(["/api/health", "/api/health/"], (_req: any, res: any) => {
    res.json({
      status: "healthy",
      checks: {
        database: { status: "ok", mode: "express-preview" },
        websocket: { status: "ok" }
      }
    });
  });

  const handleGetRooms = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const enriched = dbRooms
      .filter(r => r.participants.some((p: any) => p.id === authUser.id))
      .map(r => enrichRoom(r, authUser.id))
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
    res.json(enriched);
  };
  app.get("/api/rooms", handleGetRooms);
  app.get("/api/rooms/", handleGetRooms);
  app.get("/api/conversations", handleGetRooms);
  app.get("/api/conversations/", handleGetRooms);

  const handleGetConversationDetail = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const { id } = req.params;
    const room = dbRooms.find(
      r => r.participants.some((p: any) => p.id === authUser.id) &&
        (r.id === id || r.participants.some((p: any) => p.id === id))
    );
    if (!room) {
      return res.status(404).json({ detail: "Conversation not found." });
    }
    const msgs = dbChatMessages
      .filter(m => m.room_id === room.id)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    res.json({
      room: enrichRoom(room, authUser.id),
      messages: msgs,
    });
  };
  app.get("/api/conversations/:id", handleGetConversationDetail);
  app.get("/api/conversations/:id/", handleGetConversationDetail);

  const handleGetRoomMessages = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const { id } = req.params;
    const room = dbRooms.find(r => r.id === id && r.participants.some((p: any) => p.id === authUser.id));
    if (!room) {
      return res.status(404).json({ detail: "Room not found." });
    }
    const msgs = dbChatMessages.filter(m => m.room_id === id);
    res.json(msgs);
  };
  app.get("/api/rooms/:id/messages", handleGetRoomMessages);
  app.get("/api/rooms/:id/messages/", handleGetRoomMessages);

  // Mark all messages in room as read
  app.post(["/api/rooms/:id/read", "/api/rooms/:id/read/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const { id } = req.params;
    const room = dbRooms.find(r => r.id === id && r.participants.some((p: any) => p.id === authUser.id));
    if (!room) {
      return res.status(404).json({ detail: "Room not found." });
    }
    dbChatMessages.forEach(m => {
      if (m.room_id === id && m.sender?.id !== authUser.id) {
        m.delivery_status = 'read';
        m.is_read = true;
      }
    });
    res.json({ status: "success", room_id: id });
  });

  const handleDirectRoom = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const { participant_id, participant_username } = req.body || {};
    if (!participant_id && !participant_username) {
      return res.status(400).json({ detail: "Either participant_id or participant_username is required." });
    }
    const existing = dbRooms.find(r =>
      r.participants.some(p => p.id === authUser.id) &&
      r.participants.some(p => (participant_id && p.id === participant_id) || (participant_username && p.username === participant_username))
    );
    if (existing) {
      return res.json(enrichRoom(existing, authUser.id));
    }
    const otherProfile = Array.from(userProfilesStore.values()).find(
      u => (participant_id && u.id === participant_id) || (participant_username && u.username === participant_username)
    );
    const newRoom = {
      id: `chat_${authUser.id}_${otherProfile?.id || participant_id || participant_username || Date.now()}`,
      name: `${otherProfile?.full_name || participant_username || 'Member'} & ${authUser.full_name || authUser.username}`,
      participants: [
        {
          id: otherProfile?.id || participant_id || `usr_${participant_username || Date.now()}`,
          username: otherProfile?.username || participant_username || "participant",
          full_name: otherProfile?.full_name || participant_username || "Participant",
          avatar: otherProfile?.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80",
          last_seen: new Date().toISOString()
        },
        {
          id: authUser.id,
          username: authUser.username,
          full_name: authUser.full_name || authUser.username,
          avatar: authUser.avatar || null,
          last_seen: new Date().toISOString()
        }
      ],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    dbRooms.push(newRoom);
    res.status(201).json(enrichRoom(newRoom, authUser.id));
  };
  app.post("/api/rooms/direct", handleDirectRoom);
  app.post("/api/rooms/direct/", handleDirectRoom);

  // GET /api/messages with room filtering
  const handleGetMessages = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const roomId = req.query.room_id || req.query.room;
    const userRoomIds = new Set(
      dbRooms.filter(r => r.participants.some((p: any) => p.id === authUser.id)).map(r => r.id)
    );
    if (roomId) {
      if (!userRoomIds.has(String(roomId))) {
        return res.status(404).json({ detail: "Room not found." });
      }
      return res.json(dbChatMessages.filter(m => m.room_id === roomId));
    }
    res.json(dbChatMessages.filter(m => userRoomIds.has(m.room_id) || m.sender?.id === authUser.id));
  };
  app.get("/api/messages", handleGetMessages);
  app.get("/api/messages/", handleGetMessages);

  // Update offer status in message metadata
  app.post(["/api/messages/:id/offer-status", "/api/messages/:id/offer-status/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const { id } = req.params;
    const { status } = req.body || {};
    if (!['pending', 'accepted', 'declined', 'paid'].includes(status)) {
      return res.status(400).json({ detail: "Invalid offer status." });
    }
    const msg = dbChatMessages.find(m => m.id === id);
    if (!msg) {
      return res.status(404).json({ detail: "Message not found" });
    }
    const room = dbRooms.find(r => r.id === msg.room_id && r.participants.some((p: any) => p.id === authUser.id));
    if (!room) {
      return res.status(403).json({ detail: "You do not have access to this conversation." });
    }
    if (!(msg as any).metadata) (msg as any).metadata = {};
    if ((msg as any).metadata.offer) {
      (msg as any).metadata.offer.status = status;
    }
    (msg as any).metadata.status = status;
    res.json({ status: "success", message: msg });
  });

  const handleCreateChatMessage = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const { room_id, content, text, message_type = 'text', metadata = {} } = req.body || {};
    const msgText = String(content || text || "").trim();
    if (!msgText) {
      return res.status(400).json({ content: ["This field may not be blank."] });
    }
    const targetRoomId = room_id || "chat_sarah";
    const r = dbRooms.find(rm => rm.id === targetRoomId && rm.participants.some((p: any) => p.id === authUser.id));
    if (!r) {
      return res.status(404).json({ detail: "Room not found or access denied." });
    }
    const newMsg = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      room_id: targetRoomId,
      sender: {
        id: authUser.id,
        username: authUser.username,
        full_name: authUser.full_name || authUser.username,
        avatar: authUser.avatar || null
      },
      content: msgText,
      text: msgText,
      message_type,
      delivery_status: "delivered",
      metadata,
      is_read: false,
      timestamp: new Date().toISOString()
    };
    dbChatMessages.push(newMsg);
    r.updated_at = newMsg.timestamp;

    // Broadcast to WebSocket clients if connected to this room
    const sockets = roomSockets.get(newMsg.room_id);
    if (sockets) {
      for (const client of sockets) {
        if (client.readyState === WebSocket.OPEN) {
          client.send(JSON.stringify({
            type: "chat_message",
            ...newMsg
          }));
        }
      }
    }

    // Trigger real-time persistent notifications for other room participants
    const preview = msgText.length > 120 ? `${msgText.slice(0, 117)}...` : msgText;
    const senderName = authUser.full_name || authUser.username;
    for (const participant of r.participants) {
      if (participant.id !== authUser.id) {
        createAndPushNotification({
          recipientId: participant.id,
          actor: toAuthorSummary(authUser),
          notificationType: "message",
          title: `New message from ${senderName}`,
          message: preview,
          actionUrl: "messages",
          metadata: {
            room_id: r.id,
            message_id: newMsg.id,
            sender_username: authUser.username,
          },
        });
      }
    }

    res.status(201).json(newMsg);
  };
  app.post("/api/messages", handleCreateChatMessage);
  app.post("/api/messages/", handleCreateChatMessage);

  // ==========================================
  // Real-Time Notifications, Jobs & Applications
  // ==========================================
  const roomSockets = new Map<string, Set<WebSocket>>();
  const notificationSockets = new Map<string, Set<WebSocket>>();

  interface NotificationRecord {
    id: string;
    recipient: string;
    actor: any;
    notification_type: string;
    type: string;
    title: string;
    message: string;
    action_url: string;
    metadata: Record<string, any>;
    is_read: boolean;
    read: boolean;
    created_at: string;
  }

  const dbNotifications: NotificationRecord[] = [
    {
      id: "notif_seed_1",
      recipient: "usr_thando_808",
      actor: null,
      notification_type: "learnership",
      type: "learnership",
      title: "New MICT SETA Learnership Available",
      message: "Naspers Labs published a new Systems Development learnership offering R5,500/month stipend in Johannesburg.",
      action_url: "learnerships",
      metadata: { opportunity_id: "learn_1" },
      is_read: false,
      read: false,
      created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    },
    {
      id: "notif_seed_2",
      recipient: "usr_thando_808",
      actor: toAuthorSummary(userProfilesStore.get("usr_lerato_solar")),
      notification_type: "job_completed",
      type: "job_completed",
      title: "Job Completed: Solar Telemetry Dashboard",
      message: "Milestone approved and escrow payout released for your Full-Stack React & Django engagement.",
      action_url: "jobs_orders",
      metadata: { job_id: "job_seed_1" },
      is_read: false,
      read: false,
      created_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
    },
    {
      id: "notif_seed_3",
      recipient: "usr_thando_808",
      actor: toAuthorSummary(userProfilesStore.get("usr_lerato_solar")),
      notification_type: "message",
      type: "message",
      title: "Message Inquiry from Lerato Khumalo",
      message: "Saw your Django Channels setup! Are you available to help with our solar telemetry portal?",
      action_url: "messages",
      metadata: { room_id: "chat_thando_lerato" },
      is_read: false,
      read: false,
      created_at: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    },
    {
      id: "notif_seed_lerato_1",
      recipient: "usr_lerato_solar",
      actor: toAuthorSummary(userProfilesStore.get("usr_thando_808")),
      notification_type: "service_booking",
      type: "service_booking",
      title: "New Solar Consultation Inquiry",
      message: "Thando Mzobe viewed your 5kW Inverter Installation package in Durban.",
      action_url: "services",
      metadata: {},
      is_read: false,
      read: false,
      created_at: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
    },
  ];

  const getUnreadNotificationCount = (userId: string): number =>
    dbNotifications.filter((n) => n.recipient === userId && !n.is_read).length;

  const pushToUserNotificationSockets = (userId: string, payload: Record<string, any>) => {
    const sockets = notificationSockets.get(userId);
    if (!sockets) return;
    const serialized = JSON.stringify(payload);
    for (const client of sockets) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  };

  const createAndPushNotification = (params: {
    recipientId: string;
    actor?: any;
    notificationType: string;
    title: string;
    message: string;
    actionUrl?: string;
    metadata?: Record<string, any>;
  }): NotificationRecord => {
    const record: NotificationRecord = {
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      recipient: params.recipientId,
      actor: params.actor || null,
      notification_type: params.notificationType,
      type: params.notificationType,
      title: params.title,
      message: params.message,
      action_url: params.actionUrl || "",
      metadata: params.metadata || {},
      is_read: false,
      read: false,
      created_at: new Date().toISOString(),
    };
    dbNotifications.unshift(record);

    const unreadCount = getUnreadNotificationCount(params.recipientId);
    pushToUserNotificationSockets(params.recipientId, {
      type: "notification_created",
      notification: record,
      unread_count: unreadCount,
    });
    return record;
  };

  const dbJobs: any[] = [
    {
      id: "job_seed_1",
      client: toAuthorSummary(userProfilesStore.get("usr_thando_808")),
      freelancer: toAuthorSummary(userProfilesStore.get("usr_lerato_solar")),
      title: "Solar Inverter IoT Telemetry Integration",
      description: "Build real-time battery telemetry alerts and inverter health dashboard.",
      category: "Renewables & IoT",
      location: "Johannesburg / Remote",
      deadline: "7 Days",
      skills_required: ["Solar PV", "IoT", "React"],
      verified_pros_only: true,
      amount: "8500.00",
      status: "in_progress",
      applications_count: 1,
      created_at: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
      completed_at: null,
    },
    {
      id: "job_seed_2",
      client: toAuthorSummary(userProfilesStore.get("usr_lerato_solar")),
      freelancer: null,
      title: "E-Commerce Booking Portal for Solar Installations",
      description: "Looking for a verified React + Django developer to build a quote calculator, site assessment booking calendar, and PayFast checkout flow.",
      category: "Engineering & UI",
      location: "Durban / Remote",
      deadline: "14 Days",
      skills_required: ["React", "TypeScript", "Django"],
      verified_pros_only: true,
      amount: "12000.00",
      status: "pending",
      applications_count: 1,
      created_at: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
      completed_at: null,
    },
    {
      id: "job_seed_3",
      client: toAuthorSummary(userProfilesStore.get("usr_thando_808")),
      freelancer: null,
      title: "Workshop Solar Backup & Surge Protection Audit",
      description: "Need an EWSETA-certified technician to inspect a 5kVA backup setup and issue compliance testing notes.",
      category: "Solar & Electrical",
      location: "Soweto, Johannesburg",
      deadline: "3 Days",
      skills_required: ["EWSETA Certified", "Solar PV Installation"],
      verified_pros_only: true,
      amount: "3200.00",
      status: "pending",
      applications_count: 1,
      created_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
      completed_at: null,
    },
  ];
  const dbJobApplications: any[] = [
    {
      id: "app_seed_1",
      job: "job_seed_2",
      opportunity_id: "",
      opportunity_title: "E-Commerce Booking Portal for Solar Installations",
      employer: toAuthorSummary(userProfilesStore.get("usr_lerato_solar")),
      applicant: toAuthorSummary(userProfilesStore.get("usr_elena_design")),
      cover_note: "Hi Lerato! I designed similar SaaS booking flows for solar installers in Cape Town and can deliver responsive UI + React architecture in 10 days.",
      proposed_rate: "11500.00",
      delivery_timeline: "10 Days",
      status: "pending",
      created_at: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
    },
    {
      id: "app_seed_2",
      job: "job_seed_3",
      opportunity_id: "",
      opportunity_title: "Workshop Solar Backup & Surge Protection Audit",
      employer: toAuthorSummary(userProfilesStore.get("usr_thando_808")),
      applicant: toAuthorSummary(userProfilesStore.get("usr_lerato_solar")),
      cover_note: "EWSETA-certified solar PV installer available this week for full load test, battery check, and surge protection sign-off.",
      proposed_rate: "3000.00",
      delivery_timeline: "2 Days",
      status: "pending",
      created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    },
  ];

  app.get(["/api/notifications", "/api/notifications/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    let list = dbNotifications.filter((n) => n.recipient === authUser.id);
    if (String(req.query.unread_only || "").toLowerCase() === "true") {
      list = list.filter((n) => !n.is_read);
    }
    if (req.query.type) {
      list = list.filter((n) => n.notification_type === String(req.query.type));
    }
    res.json({
      count: list.length,
      unread_count: getUnreadNotificationCount(authUser.id),
      next: null,
      previous: null,
      results: list,
    });
  });

  app.get(["/api/notifications/unread-count", "/api/notifications/unread-count/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    res.json({ unread_count: getUnreadNotificationCount(authUser.id) });
  });

  app.post(["/api/notifications/mark-all-read", "/api/notifications/mark-all-read/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    let updatedCount = 0;
    for (const notif of dbNotifications) {
      if (notif.recipient === authUser.id && !notif.is_read) {
        notif.is_read = true;
        notif.read = true;
        updatedCount += 1;
      }
    }
    pushToUserNotificationSockets(authUser.id, {
      type: "notifications_read_sync",
      notification_id: null,
      mark_all: true,
      unread_count: 0,
    });
    res.json({ status: "success", unread_count: 0, updated_count: updatedCount });
  });

  const handleMarkSingleNotifRead = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const notif = dbNotifications.find(
      (n) => n.id === req.params.id && n.recipient === authUser.id
    );
    if (!notif) {
      return res.status(404).json({ detail: "Notification not found." });
    }
    notif.is_read = true;
    notif.read = true;
    const unreadCount = getUnreadNotificationCount(authUser.id);
    pushToUserNotificationSockets(authUser.id, {
      type: "notifications_read_sync",
      notification_id: notif.id,
      mark_all: false,
      unread_count: unreadCount,
    });
    res.json({ status: "success", unread_count: unreadCount, notification: notif });
  };
  app.post(["/api/notifications/:id/read", "/api/notifications/:id/read/"], handleMarkSingleNotifRead);
  app.patch(["/api/notifications/:id/read", "/api/notifications/:id/read/"], handleMarkSingleNotifRead);

  app.delete(["/api/notifications/:id", "/api/notifications/:id/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const idx = dbNotifications.findIndex(
      (n) => n.id === req.params.id && n.recipient === authUser.id
    );
    if (idx === -1) {
      return res.status(404).json({ detail: "Notification not found." });
    }
    dbNotifications.splice(idx, 1);
    res.status(204).send();
  });

  const isVerifiedPro = (u: any): boolean => Boolean(u?.verified || u?.seta_verified || u?.is_verified);

  app.get(["/api/jobs", "/api/jobs/"], (req: any, res: any) => {
    const statusFilter = String(req.query.status || "").trim();
    const categoryFilter = String(req.query.category || "").trim().toLowerCase();
    const search = String(req.query.search || "").trim().toLowerCase();

    const filtered = dbJobs.filter((j) => {
      if (statusFilter && statusFilter !== "all" && j.status !== statusFilter) return false;
      if (categoryFilter && categoryFilter !== "all" && String(j.category || "").toLowerCase() !== categoryFilter) {
        return false;
      }
      if (search) {
        const hay = `${j.title} ${j.description} ${j.category || ""} ${j.location || ""} ${(j.skills_required || []).join(" ")}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
    res.json({ count: filtered.length, next: null, previous: null, results: filtered });
  });

  app.post(["/api/jobs", "/api/jobs/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const body = req.body || {};
    const title = String(body.title || "").trim();
    if (!title) {
      return res.status(400).json({ title: ["This field is required."] });
    }
    const amountNum = Number(body.amount ?? 0);
    if (!Number.isFinite(amountNum) || amountNum < 0) {
      return res.status(400).json({ amount: ["Budget amount must be a valid non-negative number."] });
    }

    let assignedFreelancer: any = null;
    if (body.freelancer_id) {
      const target = userProfilesStore.get(String(body.freelancer_id));
      if (!target) {
        return res.status(404).json({ freelancer_id: ["Selected professional was not found."] });
      }
      if (target.id === authUser.id) {
        return res.status(400).json({ freelancer_id: ["You cannot hire yourself."] });
      }
      assignedFreelancer = toAuthorSummary(target);
    }

    const skillsRequired = Array.isArray(body.skills_required)
      ? body.skills_required.map((s: any) => String(s).trim()).filter(Boolean)
      : typeof body.skills_required === "string"
        ? body.skills_required.split(",").map((s: string) => s.trim()).filter(Boolean)
        : [];

    const newJob = {
      id: `job_${Date.now()}`,
      client: toAuthorSummary(authUser),
      freelancer: assignedFreelancer,
      title,
      description: String(body.description || "").trim(),
      category: String(body.category || "General Tech & Trades").trim(),
      location: String(body.location || "Remote / South Africa").trim(),
      deadline: String(body.deadline || "Flexible").trim(),
      skills_required: skillsRequired,
      verified_pros_only: body.verified_pros_only === undefined ? true : Boolean(body.verified_pros_only),
      amount: amountNum.toFixed(2),
      status: assignedFreelancer ? "in_progress" : "pending",
      applications_count: 0,
      created_at: new Date().toISOString(),
      completed_at: null,
    };
    dbJobs.unshift(newJob);

    if (assignedFreelancer) {
      const clientName = authUser.full_name || authUser.username;
      createAndPushNotification({
        recipientId: assignedFreelancer.id,
        actor: toAuthorSummary(authUser),
        notificationType: "service_booking",
        title: `Direct Hire Offer: ${newJob.title}`,
        message: `${clientName} hired you for "${newJob.title}" (R${newJob.amount}).`,
        actionUrl: "jobs_orders",
        metadata: { job_id: newJob.id },
      });
    }

    res.status(201).json(newJob);
  });

  app.get(["/api/jobs/:id/applications", "/api/jobs/:id/applications/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const job = dbJobs.find((j) => j.id === req.params.id);
    if (!job) {
      return res.status(404).json({ detail: "Job not found." });
    }
    if (job.client?.id !== authUser.id) {
      return res.status(403).json({
        detail: "Only the client who posted this job can review submitted proposals.",
      });
    }
    const list = dbJobApplications.filter((a) => a.job === job.id);
    res.json({ count: list.length, results: list });
  });

  app.post(["/api/jobs/:id/apply", "/api/jobs/:id/apply/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const job = dbJobs.find((j) => j.id === req.params.id);
    if (!job) {
      return res.status(404).json({ detail: "Job not found." });
    }
    if (job.client?.id === authUser.id) {
      return res.status(400).json({ detail: "You cannot apply to your own job listing." });
    }
    if (job.status !== "pending") {
      return res.status(400).json({ detail: "This job is no longer accepting proposals." });
    }
    if (job.verified_pros_only !== false && !isVerifiedPro(authUser)) {
      return res.status(403).json({
        detail: "Only verified professionals (Verified Pro or SETA Accredited) can apply to job listings.",
      });
    }
    if (dbJobApplications.some((a) => a.job === job.id && a.applicant?.id === authUser.id)) {
      return res.status(400).json({ detail: "You have already submitted a proposal for this job." });
    }

    const application = {
      id: `app_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      job: job.id,
      opportunity_id: "",
      opportunity_title: job.title,
      employer: job.client,
      applicant: toAuthorSummary(authUser),
      cover_note: String(req.body?.cover_note || "").trim(),
      proposed_rate: req.body?.proposed_rate !== undefined && req.body?.proposed_rate !== null && req.body?.proposed_rate !== ""
        ? Number(req.body.proposed_rate).toFixed(2)
        : null,
      delivery_timeline: String(req.body?.delivery_timeline || "7 Days").trim(),
      status: "pending",
      created_at: new Date().toISOString(),
    };
    dbJobApplications.unshift(application);
    job.applications_count = (job.applications_count || 0) + 1;

    const applicantName = authUser.full_name || authUser.username;
    createAndPushNotification({
      recipientId: job.client.id,
      actor: toAuthorSummary(authUser),
      notificationType: "job_application",
      title: `New Job Application: ${job.title}`,
      message: `${applicantName} applied for "${job.title}". Review their proposal in My Jobs / Orders.`,
      actionUrl: "jobs_orders",
      metadata: { job_id: job.id, application_id: application.id },
    });

    res.status(201).json(application);
  });

  app.post(["/api/jobs/:id/complete", "/api/jobs/:id/complete/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const job = dbJobs.find((j) => j.id === req.params.id);
    if (!job) {
      return res.status(404).json({ detail: "Job not found." });
    }
    if (job.client?.id !== authUser.id && job.freelancer?.id !== authUser.id) {
      return res.status(403).json({ detail: "Only job participants can complete this engagement." });
    }
    const wasCompleted = job.status === "completed";
    job.status = "completed";
    job.completed_at = new Date().toISOString();

    if (!wasCompleted) {
      const recipientId = job.freelancer?.id && job.freelancer.id !== authUser.id
        ? job.freelancer.id
        : job.client?.id;
      if (recipientId) {
        createAndPushNotification({
          recipientId,
          actor: toAuthorSummary(authUser),
          notificationType: "job_completed",
          title: `Job Completed: ${job.title}`,
          message: `"${job.title}" has been marked completed.`,
          actionUrl: "jobs_orders",
          metadata: { job_id: job.id },
        });
      }
    }
    res.json(job);
  });

  app.get(["/api/job-applications", "/api/job-applications/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const jobFilter = req.query.job ? String(req.query.job) : null;
    const list = dbJobApplications.filter((a) => {
      const isParticipant = a.applicant?.id === authUser.id || a.employer?.id === authUser.id;
      if (!isParticipant) return false;
      if (jobFilter && a.job !== jobFilter) return false;
      return true;
    });
    res.json({ count: list.length, next: null, previous: null, results: list });
  });

  app.post(["/api/job-applications", "/api/job-applications/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const body = req.body || {};
    const jobId = body.job_id || body.job;
    const opportunityId = String(body.opportunity_id || "").trim();
    const opportunityTitle = String(body.opportunity_title || "").trim();

    const job = jobId ? dbJobs.find((j) => j.id === String(jobId)) : null;
    if (jobId && !job) {
      return res.status(404).json({ detail: "Job not found." });
    }
    if (!job && !opportunityId && !opportunityTitle) {
      return res.status(400).json({ detail: "Please specify job_id or opportunity_id/opportunity_title." });
    }
    if (job) {
      if (job.client?.id === authUser.id) {
        return res.status(400).json({ detail: "You cannot apply to your own job listing." });
      }
      if (job.status !== "pending") {
        return res.status(400).json({ detail: "This job is no longer accepting proposals." });
      }
      if (job.verified_pros_only !== false && !isVerifiedPro(authUser)) {
        return res.status(403).json({
          detail: "Only verified professionals (Verified Pro or SETA Accredited) can apply to job listings.",
        });
      }
      if (dbJobApplications.some((a) => a.job === job.id && a.applicant?.id === authUser.id)) {
        return res.status(400).json({ detail: "You have already submitted a proposal for this job." });
      }
    }

    let employerProfile = job ? job.client : null;
    if (!employerProfile && body.employer_id) {
      const emp = userProfilesStore.get(String(body.employer_id));
      if (emp) employerProfile = toAuthorSummary(emp);
    }

    const titleLabel = opportunityTitle || job?.title || "SETA Learnership";
    const application = {
      id: `app_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      job: job ? job.id : null,
      opportunity_id: opportunityId,
      opportunity_title: titleLabel,
      employer: employerProfile,
      applicant: toAuthorSummary(authUser),
      cover_note: String(body.cover_note || "").trim(),
      proposed_rate: body.proposed_rate !== undefined && body.proposed_rate !== null && body.proposed_rate !== ""
        ? Number(body.proposed_rate).toFixed(2)
        : null,
      delivery_timeline: String(body.delivery_timeline || "7 Days").trim(),
      status: "pending",
      created_at: new Date().toISOString(),
    };
    dbJobApplications.unshift(application);
    if (job) {
      job.applications_count = (job.applications_count || 0) + 1;
    }

    const applicantName = authUser.full_name || authUser.username;
    if (employerProfile && employerProfile.id !== authUser.id) {
      createAndPushNotification({
        recipientId: employerProfile.id,
        actor: toAuthorSummary(authUser),
        notificationType: "job_application",
        title: `New Job Application: ${titleLabel}`,
        message: `${applicantName} applied for "${titleLabel}". Review their proposal in My Jobs / Orders.`,
        actionUrl: "jobs_orders",
        metadata: { job_id: job?.id || null, application_id: application.id, opportunity_id: opportunityId },
      });
    } else {
      createAndPushNotification({
        recipientId: authUser.id,
        actor: toAuthorSummary(authUser),
        notificationType: "learnership",
        title: `Learnership Application Submitted: ${titleLabel}`,
        message: `Your CV & Matric certificate have been transmitted to the SETA employer desk for ${titleLabel}.`,
        actionUrl: "learnerships",
        metadata: { application_id: application.id, opportunity_id: opportunityId },
      });
    }

    res.status(201).json(application);
  });

  app.post(["/api/job-applications/:id/review", "/api/job-applications/:id/review/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const application = dbJobApplications.find((a) => a.id === req.params.id);
    if (!application) {
      return res.status(404).json({ detail: "Proposal not found." });
    }
    const job = application.job ? dbJobs.find((j) => j.id === application.job) : null;
    const employerId = application.employer?.id || job?.client?.id;
    if (employerId !== authUser.id) {
      return res.status(403).json({
        detail: "Only the client who posted this job can review proposals.",
      });
    }

    const decision = String(req.body?.action || req.body?.status || "").trim().toLowerCase();
    if (!["accept", "accepted", "shortlist", "shortlisted", "reject", "rejected"].includes(decision)) {
      return res.status(400).json({ detail: "action must be one of 'accept', 'shortlist', or 'reject'." });
    }

    const clientName = authUser.full_name || authUser.username;
    const titleLabel = application.opportunity_title || job?.title || "Job";

    if (decision === "accept" || decision === "accepted") {
      application.status = "accepted";
      if (job) {
        job.freelancer = application.applicant;
        job.status = "in_progress";
        if (application.proposed_rate !== null && application.proposed_rate !== undefined) {
          job.amount = String(application.proposed_rate);
        }
        for (const other of dbJobApplications) {
          if (other.job === job.id && other.id !== application.id && (other.status === "pending" || other.status === "shortlisted")) {
            other.status = "rejected";
          }
        }
      }
      createAndPushNotification({
        recipientId: application.applicant.id,
        actor: toAuthorSummary(authUser),
        notificationType: "service_booking",
        title: `Proposal Accepted: ${titleLabel}`,
        message: `${clientName} accepted your proposal for "${titleLabel}". Your contract is now active!`,
        actionUrl: "jobs_orders",
        metadata: { job_id: job?.id || null, application_id: application.id },
      });
    } else if (decision === "shortlist" || decision === "shortlisted") {
      application.status = "shortlisted";
      createAndPushNotification({
        recipientId: application.applicant.id,
        actor: toAuthorSummary(authUser),
        notificationType: "job_application",
        title: `Proposal Shortlisted: ${titleLabel}`,
        message: `${clientName} shortlisted your proposal for "${titleLabel}".`,
        actionUrl: "jobs_orders",
        metadata: { job_id: job?.id || null, application_id: application.id },
      });
    } else {
      application.status = "rejected";
      createAndPushNotification({
        recipientId: application.applicant.id,
        actor: toAuthorSummary(authUser),
        notificationType: "job_application",
        title: `Proposal Update: ${titleLabel}`,
        message: `${clientName} moved forward with another candidate for "${titleLabel}".`,
        actionUrl: "jobs_orders",
        metadata: { job_id: job?.id || null, application_id: application.id },
      });
    }

    res.json({
      status: "success",
      application,
      job: job || null,
    });
  });

  // ==========================================
  // Pre-Signed Media Uploads (R2 / S3 Compatible Local Preview)
  // ==========================================
  const ALLOWED_MEDIA_MIME_EXT: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov",
  };
  const ALLOWED_MEDIA_FOLDERS = new Set(["avatars", "posts", "reels", "chat", "uploads"]);
  const uploadedMediaStore = new Map<
    string,
    { buffer: Buffer; contentType: string; key: string; ownerId: string; createdAt: number }
  >();

  const signMediaUploadParams = (
    mediaId: string,
    key: string,
    contentType: string,
    maxBytes: number,
    exp: number
  ): string => {
    const payload = `${mediaId}|${key}|${contentType}|${maxBytes}|${exp}`;
    return crypto.createHmac("sha256", JWT_SECRET).update(payload).digest("base64url");
  };

  const handlePresignMedia = (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;

    const filename = String(req.body?.filename || "").trim();
    const contentType = String(req.body?.content_type || "").trim().toLowerCase().split(";")[0];
    const folder = String(req.body?.folder || "uploads").trim().toLowerCase();
    const rawSize = req.body?.file_size;

    if (!filename) {
      return res.status(400).json({ filename: ["Filename is required."] });
    }
    const ext = ALLOWED_MEDIA_MIME_EXT[contentType];
    if (!ext) {
      return res.status(400).json({
        content_type: ["Unsupported media type. Allowed types: JPEG, PNG, WEBP, GIF, MP4, WEBM, MOV."],
      });
    }
    if (!ALLOWED_MEDIA_FOLDERS.has(folder)) {
      return res.status(400).json({ folder: ["Invalid upload folder."] });
    }

    const isVideo = contentType.startsWith("video/");
    const maxBytes = isVideo ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
    if (rawSize !== undefined && rawSize !== null) {
      const sizeNum = Number(rawSize);
      if (!Number.isFinite(sizeNum) || sizeNum <= 0) {
        return res.status(400).json({ file_size: ["Invalid file size."] });
      }
      if (sizeNum > maxBytes) {
        return res.status(400).json({
          file_size: [`File exceeds maximum allowed size of ${maxBytes / (1024 * 1024)} MB.`],
        });
      }
    }

    const mediaId = `${crypto.randomUUID()}.${ext}`;
    const objectKey = `${folder}/${authUser.id}/${mediaId}`;
    const expiresIn = 300;
    const exp = Math.floor(Date.now() / 1000) + expiresIn;
    const sig = signMediaUploadParams(mediaId, objectKey, contentType, maxBytes, exp);

    const uploadUrl = `/api/media/local-upload/${encodeURIComponent(mediaId)}?exp=${exp}&ct=${encodeURIComponent(
      contentType
    )}&max=${maxBytes}&key=${encodeURIComponent(objectKey)}&owner=${encodeURIComponent(authUser.id)}&sig=${encodeURIComponent(sig)}`;
    const fileUrl = `/api/media/files/${encodeURIComponent(mediaId)}`;

    return res.json({
      upload_url: uploadUrl,
      file_url: fileUrl,
      key: objectKey,
      method: "PUT",
      headers: { "Content-Type": contentType },
      media_type: isVideo ? "video" : "image",
      mode: "local_signed",
      expires_in: expiresIn,
    });
  };

  app.post(["/api/media/presign", "/api/media/presign/", "/api/uploads/presign", "/api/uploads/presign/"], handlePresignMedia);

  app.put(
    ["/api/media/local-upload/:mediaId", "/api/media/local-upload/:mediaId/"],
    express.raw({ type: "*/*", limit: "52mb" }),
    (req: any, res: any) => {
      const mediaId = String(req.params.mediaId || "");
      const exp = Number(req.query.exp || 0);
      const ct = String(req.query.ct || "").toLowerCase().split(";")[0].trim();
      const maxBytes = Number(req.query.max || 0);
      const key = String(req.query.key || "");
      const ownerId = String(req.query.owner || "");
      const sig = String(req.query.sig || "");

      if (!mediaId || !exp || !ct || !maxBytes || !key || !sig) {
        return res.status(403).json({ detail: "Missing upload signature parameters." });
      }
      if (exp < Math.floor(Date.now() / 1000)) {
        return res.status(403).json({ detail: "Pre-signed upload URL expired." });
      }

      const expectedSig = signMediaUploadParams(mediaId, key, ct, maxBytes, exp);
      const sigBuf = Buffer.from(sig);
      const expectedBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        return res.status(403).json({ detail: "Invalid upload signature." });
      }

      const incomingCt = String(req.headers["content-type"] || "").toLowerCase().split(";")[0].trim();
      if (incomingCt && incomingCt !== ct) {
        return res.status(400).json({ detail: "Content-Type does not match signed policy." });
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ detail: "Uploaded file body is empty." });
      }
      if (req.body.length > maxBytes) {
        return res.status(413).json({ detail: "Uploaded file exceeds signed size limit." });
      }

      if (uploadedMediaStore.size >= 100) {
        const oldestKey = uploadedMediaStore.keys().next().value;
        if (oldestKey) uploadedMediaStore.delete(oldestKey);
      }

      uploadedMediaStore.set(mediaId, {
        buffer: req.body,
        contentType: ct,
        key,
        ownerId,
        createdAt: Date.now(),
      });

      return res.json({
        file_url: `/api/media/files/${encodeURIComponent(mediaId)}`,
        key,
      });
    }
  );

  app.get(["/api/media/files/:mediaId", "/api/media/files/:mediaId/"], (req: any, res: any) => {
    const mediaId = String(req.params.mediaId || "");
    const stored = uploadedMediaStore.get(mediaId);
    if (!stored) {
      return res.status(404).json({ detail: "Media file not found." });
    }
    res.setHeader("Content-Type", stored.contentType);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.send(stored.buffer);
  });

  // ==========================================
  // Live Audio / Video Sessions (WebRTC + LiveKit SDK)
  // ==========================================
  interface LiveSessionParticipantRecord {
    id: string;
    user_id: string;
    username: string;
    name: string;
    avatar: string;
    role: "host" | "speaker" | "listener";
    hand_raised: boolean;
    is_muted: boolean;
    is_camera_on: boolean;
    is_screen_sharing: boolean;
    joined_at: string;
  }

  interface LiveSessionMessageRecord {
    id: string;
    session_id: string;
    sender_id: string;
    sender_name: string;
    sender_username: string;
    sender_avatar: string;
    content: string;
    is_host: boolean;
    created_at: string;
  }

  interface LiveSessionRecord {
    id: string;
    title: string;
    subtitle: string;
    description: string;
    category: "Tech" | "Design" | "Trades" | "Business" | "Career";
    media_mode: "audio" | "video";
    agenda: string[];
    host_id: string;
    host_role: string;
    status: "live" | "upcoming" | "replay";
    duration: string;
    scheduled_for: string | null;
    scheduled_date_formatted: string;
    is_paid: boolean;
    price_amount: number;
    price_currency: string;
    livekit_room_name: string;
    recording_url: string;
    replay_views_count: number;
    linked_service_id: string | null;
    linked_service_title: string | null;
    created_at: string;
    notified_user_ids: Set<string>;
    ticket_holder_ids: Set<string>;
    participants: Map<string, LiveSessionParticipantRecord>;
    messages: LiveSessionMessageRecord[];
  }

  const makeHostParticipant = (userId: string, mediaMode: "audio" | "video"): LiveSessionParticipantRecord => {
    const hostUser = userProfilesStore.get(userId);
    return {
      id: `part_${userId}`,
      user_id: userId,
      username: hostUser?.username || "host",
      name: hostUser?.full_name || hostUser?.username || "Verified Host",
      avatar: hostUser?.avatar || "",
      role: "host",
      hand_raised: false,
      is_muted: false,
      is_camera_on: mediaMode === "video",
      is_screen_sharing: false,
      joined_at: new Date().toISOString(),
    };
  };

  const dbLiveSessions: LiveSessionRecord[] = [
    {
      id: "session_live_1",
      title: "Solar Inverter Sizing & Load-Shedding Backup Blueprint",
      subtitle: "Live trade breakdown: sizing hybrid inverters, lithium battery bank calculations, and SANS CoC safety compliance.",
      description: "Join master solar technicians for a live WebRTC workshop. We walk through domestic & commercial blueprints, peak surge sizing, and wiring safety standards.",
      category: "Trades",
      media_mode: "video",
      agenda: [
        "PV system sizing calculations & panel string voltage formulas",
        "Lithium LiFePO4 battery selection & C-rate discharge curves",
        "Load-shedding automated switchover and SANS wiring compliance",
        "Live Q&A: troubleshooting error codes on Deye & Sunsynk systems",
      ],
      host_id: "usr_lerato_solar",
      host_role: "Master Solar Technician & SANS Assessor",
      status: "live",
      duration: "60 mins",
      scheduled_for: null,
      scheduled_date_formatted: "Live Right Now",
      is_paid: false,
      price_amount: 0,
      price_currency: "$",
      livekit_room_name: "skillhub-solar-blueprint-1",
      recording_url: "",
      replay_views_count: 0,
      linked_service_id: "srv_2",
      linked_service_title: "Home Solar Assessment & CoC Verification",
      created_at: new Date(Date.now() - 1000 * 60 * 25).toISOString(),
      notified_user_ids: new Set(),
      ticket_holder_ids: new Set(),
      participants: new Map([
        ["usr_lerato_solar", makeHostParticipant("usr_lerato_solar", "video")],
      ]),
      messages: [
        {
          id: "lmsg_seed_1",
          session_id: "session_live_1",
          sender_id: "usr_lerato_solar",
          sender_name: "Lerato Ndlovu",
          sender_username: "lerato_solar",
          sender_avatar: userProfilesStore.get("usr_lerato_solar")?.avatar || "",
          content: "Welcome everyone! Turn on your audio or raise your hand if you have a Sunsynk or Deye wiring question.",
          is_host: true,
          created_at: new Date(Date.now() - 1000 * 60 * 10).toISOString(),
        },
      ],
    },
    {
      id: "session_live_2",
      title: "From Junior Dev to $4,000/mo Remote Contracts: The Global Playbook",
      subtitle: "Proven tactics on landing international software clients from Africa, structuring contracts, and timezone management.",
      description: "An exclusive live masterclass breaking down cold outreach that converts, GitHub portfolio auditing, and payment protection with escrow.",
      category: "Tech",
      media_mode: "video",
      agenda: [
        "Positioning your GitHub and LinkedIn for US & European recruiters",
        "The 3-tier freelance proposal that beats low-ball bids",
        "Tax compliance, foreign currency accounts, and international wire handling",
        "Live portfolio & architecture screen-share teardown",
      ],
      host_id: "usr_thando_808",
      host_role: "Lead Full-Stack Engineer & Tech Mentor",
      status: "live",
      duration: "75 mins",
      scheduled_for: null,
      scheduled_date_formatted: "Live Right Now",
      is_paid: true,
      price_amount: 25,
      price_currency: "$",
      livekit_room_name: "skillhub-remote-playbook-2",
      recording_url: "",
      replay_views_count: 0,
      linked_service_id: null,
      linked_service_title: null,
      created_at: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
      notified_user_ids: new Set(),
      ticket_holder_ids: new Set(),
      participants: new Map([
        ["usr_thando_808", makeHostParticipant("usr_thando_808", "video")],
      ]),
      messages: [
        {
          id: "lmsg_seed_2",
          session_id: "session_live_2",
          sender_id: "usr_thando_808",
          sender_name: "Thando Mzobe",
          sender_username: "thando_dev",
          sender_avatar: userProfilesStore.get("usr_thando_808")?.avatar || "",
          content: "Welcome to the masterclass! Drop your GitHub handle or portfolio question here.",
          is_host: true,
          created_at: new Date(Date.now() - 1000 * 60 * 8).toISOString(),
        },
      ],
    },
    {
      id: "session_upcoming_1",
      title: "Product Design Systems with Figma & Tokens: From Wireframe to Code",
      subtitle: "Build scalable typography scale, dark/light themes, and WCAG-accessible components that devs love.",
      description: "Hands-on upcoming masterclass for UI/UX designers building enterprise-grade design systems.",
      category: "Design",
      media_mode: "video",
      agenda: [
        "Atomic design architecture and variable token setups in Figma",
        "Dark mode color contrast ratios conforming to WCAG 2.1 AA",
        "Handoff workflows: exporting JSON tokens to Tailwind CSS",
      ],
      host_id: "usr_elena_ui",
      host_role: "Lead Product Designer",
      status: "upcoming",
      duration: "90 mins",
      scheduled_for: "2026-12-04T16:00:00Z",
      scheduled_date_formatted: "Friday, Dec 4 • 18:00 SAST",
      is_paid: false,
      price_amount: 0,
      price_currency: "$",
      livekit_room_name: "skillhub-design-tokens-3",
      recording_url: "",
      replay_views_count: 0,
      linked_service_id: null,
      linked_service_title: null,
      created_at: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
      notified_user_ids: new Set(["usr_thando_808"]),
      ticket_holder_ids: new Set(),
      participants: new Map([
        ["usr_elena_ui", makeHostParticipant("usr_elena_ui", "video")],
      ]),
      messages: [],
    },
    {
      id: "session_replay_1",
      title: "Starting a High-Margin Solar & Inverter Installation Business in SA",
      subtitle: "Cost structure, supplier wholesale vetting, CoC compliance, and client acquisition without paid ads.",
      description: "Recorded live masterclass covering everything required to register, staff, and run a profitable solar contracting firm in South Africa.",
      category: "Business",
      media_mode: "audio",
      agenda: [
        "Wholesale equipment supplier accounts & warranty terms",
        "Contract templates, customer warranties, and dispute minimization",
        "Pricing models: flat rate vs margin-on-hardware formulas",
      ],
      host_id: "usr_lerato_solar",
      host_role: "Master Solar Technician & SANS Assessor",
      status: "replay",
      duration: "54 mins",
      scheduled_for: null,
      scheduled_date_formatted: "Recorded Replay",
      is_paid: false,
      price_amount: 0,
      price_currency: "$",
      livekit_room_name: "skillhub-solar-business-replay",
      recording_url: "https://actions.google.com/sounds/v1/ambiences/coffee_shop.ogg",
      replay_views_count: 1840,
      linked_service_id: "srv_2",
      linked_service_title: "Home Solar Assessment & CoC Verification",
      created_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
      notified_user_ids: new Set(),
      ticket_holder_ids: new Set(),
      participants: new Map([
        ["usr_lerato_solar", makeHostParticipant("usr_lerato_solar", "audio")],
      ]),
      messages: [],
    },
  ];

  const serializeLiveSession = (s: LiveSessionRecord, viewerUser: any | null) => {
    const hostProfile = userProfilesStore.get(s.host_id);
    const hostSummary = hostProfile
      ? toAuthorSummary(hostProfile)
      : {
          id: s.host_id,
          username: "host",
          full_name: "Verified Host",
          avatar: "",
          verified: true,
        };
    const allParticipants = Array.from(s.participants.values());
    const speakers = allParticipants.filter((p) => p.role === "host" || p.role === "speaker");
    const listeners = allParticipants.filter((p) => p.role === "listener");
    const hasTicket = !s.is_paid || (viewerUser && (viewerUser.id === s.host_id || s.ticket_holder_ids.has(viewerUser.id)));
    return {
      id: s.id,
      title: s.title,
      subtitle: s.subtitle,
      description: s.description,
      category: s.category,
      media_mode: s.media_mode,
      agenda: s.agenda,
      host: hostSummary,
      host_role: s.host_role,
      status: s.status,
      speakers_count: speakers.length,
      listeners_count: listeners.length,
      duration: s.duration,
      scheduled_for: s.scheduled_for,
      scheduled_date_formatted: s.scheduled_date_formatted,
      starts_in_text: s.status === "live" ? "Live Now" : s.status === "replay" ? "Recorded Replay" : (s.scheduled_date_formatted || "Scheduled Soon"),
      is_paid: s.is_paid,
      price_amount: s.price_amount,
      price_currency: s.price_currency,
      has_ticket: Boolean(hasTicket),
      is_notified: Boolean(viewerUser && s.notified_user_ids.has(viewerUser.id)),
      livekit_room_name: s.livekit_room_name,
      speakers,
      listeners,
      recording_url: s.recording_url,
      replay_views_count: s.replay_views_count,
      linked_service_id: s.linked_service_id,
      linked_service_title: s.linked_service_title,
      created_at: s.created_at,
    };
  };

  const sessionSockets = new Map<string, Map<WebSocket, string>>();

  const broadcastSessionEvent = (sessionId: string, payload: Record<string, any>, filterUserId?: string) => {
    const roomMap = sessionSockets.get(sessionId);
    if (!roomMap) return;
    const raw = JSON.stringify(payload);
    for (const [sock, uid] of roomMap.entries()) {
      if (sock.readyState === WebSocket.OPEN && (!filterUserId || uid === filterUserId)) {
        sock.send(raw);
      }
    }
  };

  app.get(["/api/live-sessions", "/api/live-sessions/"], (req: any, res: any) => {
    const authHeader = String(req.headers.authorization || "");
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const verified = token ? verifyJwt(token, "access") : null;
    const viewerUser = verified ? userProfilesStore.get(verified.user_id) || null : null;

    const statusFilter = String(req.query.status || "").trim();
    const categoryFilter = String(req.query.category || "").trim();
    const search = String(req.query.search || "").trim().toLowerCase();

    const filtered = dbLiveSessions.filter((s) => {
      if (statusFilter && statusFilter !== "all" && s.status !== statusFilter) return false;
      if (categoryFilter === "Free" && s.is_paid) return false;
      if (categoryFilter === "Paid" && !s.is_paid) return false;
      if (categoryFilter && !["All", "Free", "Paid"].includes(categoryFilter) && s.category !== categoryFilter) {
        return false;
      }
      if (search) {
        const hostName = userProfilesStore.get(s.host_id)?.full_name || "";
        const hay = `${s.title} ${s.subtitle} ${s.description} ${hostName} ${s.agenda.join(" ")}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    res.json({
      count: filtered.length,
      results: filtered.map((s) => serializeLiveSession(s, viewerUser)),
    });
  });

  app.post(["/api/live-sessions", "/api/live-sessions/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;

    const body = req.body || {};
    const title = String(body.title || "").trim();
    if (!title) {
      return res.status(400).json({ title: ["Session title is required."] });
    }

    const mediaMode: "audio" | "video" = body.media_mode === "audio" ? "audio" : "video";
    const statusVal: "live" | "upcoming" = body.status === "upcoming" ? "upcoming" : "live";
    const isPaid = Boolean(body.is_paid);
    const priceAmount = isPaid ? Math.max(0, Number(body.price_amount || 25)) : 0;
    const validCategories = new Set(["Tech", "Design", "Trades", "Business", "Career"]);
    const category = validCategories.has(String(body.category)) ? body.category : "Tech";

    const id = `session_${Date.now()}`;
    const roomName = `skillhub-room-${crypto.randomBytes(6).toString("hex")}`;
    const newRecord: LiveSessionRecord = {
      id,
      title,
      subtitle: String(body.subtitle || "").trim(),
      description: String(body.description || title).trim(),
      category,
      media_mode: mediaMode,
      agenda: Array.isArray(body.agenda) ? body.agenda.map((a: any) => String(a).trim()).filter(Boolean) : [title],
      host_id: authUser.id,
      host_role: authUser.title || "Verified Host",
      status: statusVal,
      duration: String(body.duration || "60 mins"),
      scheduled_for: body.scheduled_for ? String(body.scheduled_for) : null,
      scheduled_date_formatted: String(body.scheduled_date_formatted || (statusVal === "live" ? "Live Right Now" : "Scheduled Soon")),
      is_paid: isPaid,
      price_amount: priceAmount,
      price_currency: String(body.price_currency || "$"),
      livekit_room_name: roomName,
      recording_url: "",
      replay_views_count: 0,
      linked_service_id: null,
      linked_service_title: null,
      created_at: new Date().toISOString(),
      notified_user_ids: new Set(),
      ticket_holder_ids: new Set([authUser.id]),
      participants: new Map([[authUser.id, makeHostParticipant(authUser.id, mediaMode)]]),
      messages: [
        {
          id: `lmsg_${Date.now()}`,
          session_id: id,
          sender_id: authUser.id,
          sender_name: authUser.full_name || authUser.username,
          sender_username: authUser.username,
          sender_avatar: authUser.avatar || "",
          content: `Welcome everyone to "${title}"! Ask questions here or raise your hand to join the stage.`,
          is_host: true,
          created_at: new Date().toISOString(),
        },
      ],
    };

    dbLiveSessions.unshift(newRecord);
    return res.status(201).json(serializeLiveSession(newRecord, authUser));
  });

  app.post(["/api/live-sessions/:id/token", "/api/live-sessions/:id/token/"], async (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;

    const session = dbLiveSessions.find((s) => s.id === req.params.id);
    if (!session) {
      return res.status(404).json({ detail: "Live session not found." });
    }

    if (session.is_paid && session.host_id !== authUser.id && !session.ticket_holder_ids.has(authUser.id)) {
      return res.status(403).json({
        detail: `Ticket required to join "${session.title}". Unlock access before entering the live stream.`,
        ticket_required: true,
        price_amount: session.price_amount,
        price_currency: session.price_currency,
      });
    }

    let participant = session.participants.get(authUser.id);
    if (!participant) {
      const role: "host" | "listener" = session.host_id === authUser.id ? "host" : "listener";
      participant = {
        id: `part_${authUser.id}`,
        user_id: authUser.id,
        username: authUser.username,
        name: authUser.full_name || authUser.username,
        avatar: authUser.avatar || "",
        role,
        hand_raised: false,
        is_muted: role === "listener",
        is_camera_on: role === "host" && session.media_mode === "video",
        is_screen_sharing: false,
        joined_at: new Date().toISOString(),
      };
      session.participants.set(authUser.id, participant);
    }

    const canPublish = participant.role === "host" || participant.role === "speaker";
    const participantsList = Array.from(session.participants.values());

    const livekitUrl = String(process.env.LIVEKIT_URL || "").trim();
    const livekitKey = String(process.env.LIVEKIT_API_KEY || "").trim();
    const livekitSecret = String(process.env.LIVEKIT_API_SECRET || "").trim();

    if (livekitUrl && livekitKey && livekitSecret) {
      const at = new AccessToken(livekitKey, livekitSecret, {
        identity: authUser.id,
        name: authUser.full_name || authUser.username,
        ttl: "4h",
      });
      at.addGrant({
        roomJoin: true,
        room: session.livekit_room_name,
        canPublish,
        canSubscribe: true,
        canPublishData: true,
      });
      const jwt = await at.toJwt();
      return res.json({
        provider: "livekit",
        session_id: session.id,
        room_name: session.livekit_room_name,
        media_mode: session.media_mode,
        role: participant.role,
        can_publish: canPublish,
        livekit_url: livekitUrl,
        token: jwt,
        participants: participantsList,
        messages: session.messages.slice(-100),
      });
    }

    let iceServers: any[] = [{ urls: "stun:stun.l.google.com:19302" }];
    if (process.env.WEBRTC_ICE_SERVERS) {
      try {
        const parsed = JSON.parse(process.env.WEBRTC_ICE_SERVERS);
        if (Array.isArray(parsed)) iceServers = parsed;
      } catch {
        // Keep STUN default
      }
    }

    return res.json({
      provider: "webrtc_mesh",
      session_id: session.id,
      room_name: session.livekit_room_name,
      media_mode: session.media_mode,
      role: participant.role,
      can_publish: canPublish,
      signaling_ws_url: `/ws/sessions/${session.id}/`,
      ice_servers: iceServers,
      participants: participantsList,
      messages: session.messages.slice(-100),
    });
  });

  app.post(["/api/live-sessions/:id/unlock", "/api/live-sessions/:id/unlock/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const session = dbLiveSessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ detail: "Live session not found." });

    session.ticket_holder_ids.add(authUser.id);
    if (session.host_id !== authUser.id) {
      const buyerName = authUser.full_name || authUser.username;
      createAndPushNotification({
        recipientId: session.host_id,
        actor: toAuthorSummary(authUser),
        notificationType: "service_booking",
        title: `Masterclass Pass Purchased: ${session.title}`,
        message: `${buyerName} unlocked access to "${session.title}".`,
        actionUrl: "audio_spaces",
        metadata: { session_id: session.id },
      });
    }
    return res.json({ status: "unlocked", has_ticket: true });
  });

  app.post(["/api/live-sessions/:id/notify", "/api/live-sessions/:id/notify/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const session = dbLiveSessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ detail: "Live session not found." });

    let isNotified = false;
    if (session.notified_user_ids.has(authUser.id)) {
      session.notified_user_ids.delete(authUser.id);
      isNotified = false;
    } else {
      session.notified_user_ids.add(authUser.id);
      isNotified = true;
    }
    return res.json({ status: "success", is_notified: isNotified });
  });

  app.post(["/api/live-sessions/:id/hand-raise", "/api/live-sessions/:id/hand-raise/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const session = dbLiveSessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ detail: "Live session not found." });

    let participant = session.participants.get(authUser.id);
    if (!participant) {
      const role: "host" | "listener" = session.host_id === authUser.id ? "host" : "listener";
      participant = {
        id: `part_${authUser.id}`,
        user_id: authUser.id,
        username: authUser.username,
        name: authUser.full_name || authUser.username,
        avatar: authUser.avatar || "",
        role,
        hand_raised: false,
        is_muted: role === "listener",
        is_camera_on: false,
        is_screen_sharing: false,
        joined_at: new Date().toISOString(),
      };
      session.participants.set(authUser.id, participant);
    }
    participant.hand_raised = !participant.hand_raised;
    broadcastSessionEvent(session.id, {
      type: "presence_sync",
      participants: Array.from(session.participants.values()),
    });
    return res.json({
      status: "success",
      hand_raised: participant.hand_raised,
      participant,
    });
  });

  app.post(["/api/live-sessions/:id/stage-role", "/api/live-sessions/:id/stage-role/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const session = dbLiveSessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ detail: "Live session not found." });
    if (session.host_id !== authUser.id) {
      return res.status(403).json({ detail: "Only the session host can manage stage speaker permissions." });
    }

    const targetUserId = String(req.body?.user_id || "");
    const newRole = String(req.body?.role || "speaker").trim().toLowerCase();
    if (newRole !== "speaker" && newRole !== "listener") {
      return res.status(400).json({ detail: "role must be speaker or listener." });
    }
    const target = session.participants.get(targetUserId);
    if (!target) {
      return res.status(404).json({ detail: "Participant is not in this session." });
    }
    if (target.user_id === session.host_id) {
      return res.status(400).json({ detail: "Cannot demote session host." });
    }
    target.role = newRole;
    target.hand_raised = false;
    if (newRole === "listener") {
      target.is_muted = true;
      target.is_camera_on = false;
      target.is_screen_sharing = false;
    }
    broadcastSessionEvent(session.id, {
      type: "presence_sync",
      participants: Array.from(session.participants.values()),
    });
    return res.json({ status: "success", participant: target });
  });

  app.post(["/api/live-sessions/:id/end", "/api/live-sessions/:id/end/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const session = dbLiveSessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ detail: "Live session not found." });
    if (session.host_id !== authUser.id) {
      return res.status(403).json({ detail: "Only the session host can end this live broadcast." });
    }
    session.status = "replay";
    session.scheduled_date_formatted = "Recorded Replay";
    broadcastSessionEvent(session.id, { type: "session_ended", session_id: session.id });
    return res.json(serializeLiveSession(session, authUser));
  });

  app.get(["/api/live-sessions/:id/messages", "/api/live-sessions/:id/messages/"], (req: any, res: any) => {
    const session = dbLiveSessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ detail: "Live session not found." });
    res.json({ results: session.messages.slice(-150) });
  });

  app.post(["/api/live-sessions/:id/messages", "/api/live-sessions/:id/messages/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const session = dbLiveSessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ detail: "Live session not found." });
    const content = String(req.body?.content || "").trim();
    if (!content) {
      return res.status(400).json({ content: ["Message content cannot be empty."] });
    }
    const msg: LiveSessionMessageRecord = {
      id: `lmsg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      session_id: session.id,
      sender_id: authUser.id,
      sender_name: authUser.full_name || authUser.username,
      sender_username: authUser.username,
      sender_avatar: authUser.avatar || "",
      content,
      is_host: session.host_id === authUser.id,
      created_at: new Date().toISOString(),
    };
    session.messages.push(msg);
    broadcastSessionEvent(session.id, { type: "chat_message", message: msg });
    return res.status(201).json(msg);
  });

  // ==========================================
  // AI Career Coach (Async Background Queue + Gemini API)
  // ==========================================
  type CareerCoachMode = "career_advice" | "cover_letter" | "career_roadmap";
  interface CareerCoachTaskRecord {
    id: string;
    user_id: string;
    mode: CareerCoachMode;
    target_role: string;
    target_company: string;
    job_description: string;
    custom_prompt: string;
    profile_snapshot: Record<string, any>;
    celery_task_id: string;
    status: "queued" | "processing" | "completed" | "failed";
    result: Record<string, any> | null;
    error_message: string;
    created_at: string;
    completed_at: string | null;
  }

  const dbCareerCoachTasks: CareerCoachTaskRecord[] = [];

  const buildCareerCoachPrompt = (task: CareerCoachTaskRecord): string => {
    const p = task.profile_snapshot || {};
    const skillsList = Array.isArray(p.skills) && p.skills.length > 0 ? p.skills.join(", ") : "General digital & workplace skills";
    const profileBlock = [
      `Member Name: ${p.name || "SkillHub Member"}`,
      `Title / Trade: ${p.title || "Emerging Professional"}`,
      `Location / Province: ${p.location || p.province || "South Africa"}`,
      `Bio: ${p.bio || "Motivated South African youth artisan/professional"}`,
      `Verified Skills: ${skillsList}`,
      `Years of Experience: ${p.years_of_experience ?? 0}`,
      `Completed Jobs on SkillHub: ${p.jobs_completed ?? 0}`,
      `Platform Rating: ${p.rating ?? 0}/5.0`,
      `SETA Accredited: ${p.seta_verified ? "Yes" : "Not yet verified"}`,
    ].join("\n");

    if (task.mode === "cover_letter") {
      return `You are a senior South African HR & SETA Learnership Career Advisor for SkillHub ZA.
Candidate Profile:
${profileBlock}
Target Role / Learnership: ${task.target_role || "Junior Specialist / Learnership"}
Target Employer / Organization: ${task.target_company || "South African Employer"}
Job Description / Context: ${task.job_description || task.custom_prompt || "General application"}

Return ONLY a valid JSON object matching this exact schema:
{
  "professionalSummary": "3-sentence executive CV summary tailored to the role and SA context",
  "keySkillsFormatted": ["• Skill alignment 1", "• Skill alignment 2", "• Skill alignment 3", "• Skill alignment 4"],
  "suggestedCoverLetter": "Complete 3-paragraph personalized cover letter referencing their real skills and location",
  "tailoringTips": ["Specific CV improvement tip 1", "Specific interview prep tip 2"]
}`;
    }

    if (task.mode === "career_roadmap") {
      return `You are the lead AI Career Architect for SkillHub ZA (South Africa's youth skills, trades & SETA marketplace).
Member Profile:
${profileBlock}
Target Career Field: ${task.target_role || "Full Stack Software Engineering"}
Career Question / Context: ${task.custom_prompt || task.job_description || "4-step career progression"}

Return ONLY a valid JSON object matching this exact schema:
{
  "field": "Target field name",
  "summary": "2-3 sentence SA market outlook tailored to their skills and location",
  "recommendedSeta": "Relevant SA SETA (e.g. MICT SETA, EWSETA, Services SETA, BankSETA)",
  "keySkillsToMaster": ["Skill 1", "Skill 2", "Skill 3", "Skill 4"],
  "steps": [
    {"phase": "Step 1 (Months 1-2)", "title": "Step Title", "description": "Actionable guidance", "recommendedCourses": ["Course 1"]},
    {"phase": "Step 2 (Months 3-5)", "title": "Step Title", "description": "Portfolio & freelance execution", "recommendedCourses": ["Course 2"]},
    {"phase": "Step 3 (Months 6-12)", "title": "Step Title", "description": "SETA learnership & ZAR stipend pathway", "recommendedCourses": ["SETA Learnership"]},
    {"phase": "Step 4 (Year 2+)", "title": "Step Title", "description": "Remote contracts / senior placement"}
  ]
}`;
    }

    return `You are the AI Career Coach on SkillHub ZA empowering South African artisans, youth developers, and freelancers.
Member Profile:
${profileBlock}
Target Goal / Role: ${task.target_role || "Career Growth & Higher Earnings"}
Specific Question / Focus: ${task.custom_prompt || task.job_description || "Analyze my profile, highlight skill gaps, recommend SA market pricing in ZAR, and give concrete next steps."}

Return ONLY a valid JSON object matching this exact schema:
{
  "headline": "Concise empowering career diagnosis headline",
  "careerAdvice": "Detailed 2-paragraph personalized guidance referencing their specific skills, rating, and province",
  "strengths": ["Strength 1 based on profile", "Strength 2", "Strength 3"],
  "skillGaps": ["High-ROI gap 1 to close", "High-ROI gap 2"],
  "recommendedActions": [
    {"title": "Action 1", "timeframe": "This Week", "impact": "Why it moves the needle"},
    {"title": "Action 2", "timeframe": "Next 30 Days", "impact": "Why it moves the needle"},
    {"title": "Action 3", "timeframe": "Next 90 Days", "impact": "Why it moves the needle"}
  ],
  "estimatedMarketRateZar": "Realistic hourly/project range in ZAR (e.g. R350 - R650/hr)",
  "recommendedSeta": "Most relevant SA SETA or accreditation pathway"
}`;
  };

  const runCareerCoachBackgroundJob = (task: CareerCoachTaskRecord, authUser: any) => {
    setImmediate(async () => {
      task.status = "processing";
      try {
        const apiKey = (process.env.GEMINI_API_KEY || "").trim();
        if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
          throw new Error(
            "GEMINI_API_KEY is not configured on the server. Add a valid Gemini API key in environment secrets to run AI Career Coach."
          );
        }
        const ai = getAi();
        if (!ai) {
          throw new Error("Unable to initialize Gemini client.");
        }

        const prompt = buildCareerCoachPrompt(task);
        const response = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
          },
        });

        const rawText = (response.text || "").trim();
        if (!rawText) {
          throw new Error("Gemini returned an empty response.");
        }
        task.result = JSON.parse(rawText);
        task.status = "completed";
        task.error_message = "";
        task.completed_at = new Date().toISOString();

        const modeLabel =
          task.mode === "cover_letter"
            ? "Tailored Cover Letter & CV"
            : task.mode === "career_roadmap"
              ? "SA Career & SETA Roadmap"
              : "Personalized Career Advice";

        createAndPushNotification({
          recipientId: authUser.id,
          notificationType: "system",
          title: `${modeLabel} Ready`,
          message: `Your personalized ${modeLabel.toLowerCase()} has been generated by AI Career Coach.`,
          actionUrl: "ai_advisor",
          metadata: { coach_task_id: task.id, mode: task.mode },
        });
      } catch (err: any) {
        console.error("AI Career Coach background task failed:", err);
        task.status = "failed";
        task.error_message = err?.message || "Failed to generate AI Career Coach response.";
        task.completed_at = new Date().toISOString();
      }
    });
  };

  app.get(["/api/ai/career-coach", "/api/ai/career-coach/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const userTasks = dbCareerCoachTasks.filter((t) => t.user_id === authUser.id);
    res.json({
      count: userTasks.length,
      results: userTasks.slice(0, 20),
    });
  });

  app.post(["/api/ai/career-coach", "/api/ai/career-coach/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;

    const body = req.body || {};
    const mode = String(body.mode || "career_advice").trim() as CareerCoachMode;
    if (!["career_advice", "cover_letter", "career_roadmap"].includes(mode)) {
      return res.status(400).json({
        mode: ["Invalid mode. Choose one of: career_advice, cover_letter, career_roadmap."],
      });
    }

    const completedJobsCount = dbJobs.filter(
      (j) => j.freelancer?.id === authUser.id && j.status === "completed"
    ).length;

    const profileSnapshot = {
      id: authUser.id,
      username: authUser.username,
      name: authUser.full_name || authUser.name || authUser.username,
      title: authUser.title || "",
      location: authUser.location || "",
      province: authUser.province || "",
      bio: authUser.bio || "",
      skills: Array.isArray(authUser.skills) ? [...authUser.skills] : [],
      years_of_experience: authUser.years_of_experience || 0,
      rating: Number(authUser.rating || 0),
      jobs_completed: completedJobsCount,
      seta_verified: Boolean(authUser.seta_verified),
    };

    const taskId = crypto.randomUUID();
    const task: CareerCoachTaskRecord = {
      id: taskId,
      user_id: authUser.id,
      mode,
      target_role: String(body.target_role || "").trim().slice(0, 200),
      target_company: String(body.target_company || "").trim().slice(0, 200),
      job_description: String(body.job_description || "").trim(),
      custom_prompt: String(body.custom_prompt || "").trim(),
      profile_snapshot: profileSnapshot,
      celery_task_id: `celery-${crypto.randomBytes(6).toString("hex")}`,
      status: "queued",
      result: null,
      error_message: "",
      created_at: new Date().toISOString(),
      completed_at: null,
    };

    dbCareerCoachTasks.unshift(task);
    runCareerCoachBackgroundJob(task, authUser);

    return res.status(202).json(task);
  });

  app.get(["/api/ai/career-coach/:taskId", "/api/ai/career-coach/:taskId/"], (req: any, res: any) => {
    const authUser = requireAuth(req, res);
    if (!authUser) return;
    const task = dbCareerCoachTasks.find(
      (t) => t.id === req.params.taskId && t.user_id === authUser.id
    );
    if (!task) {
      return res.status(404).json({ detail: "Career coach task not found." });
    }
    return res.json(task);
  });

  // Catch-all JSON 404 for unmatched /api/* routes so they never leak into Vite's /api proxy
  app.all("/api/*", (req, res) => {
    res.status(404).json({
      detail: `API endpoint not found: ${req.method} ${req.originalUrl}`
    });
  });

  return {
    app,
    verifyJwt,
    userProfilesStore,
    dbLiveSessions,
    sessionSockets,
    broadcastSessionEvent,
    notificationSockets,
    pushToUserNotificationSockets,
    getUnreadNotificationCount,
    dbNotifications,
    dbChatMessages,
    dbRooms,
    roomSockets,
    createAndPushNotification,
  };
}

export async function startServer() {
  const PORT = Number(process.env.PORT || 3000);
  const {
    app,
    verifyJwt,
    userProfilesStore,
    dbLiveSessions,
    sessionSockets,
    broadcastSessionEvent,
    notificationSockets,
    pushToUserNotificationSockets,
    getUnreadNotificationCount,
    dbNotifications,
    dbChatMessages,
    dbRooms,
    roomSockets,
    createAndPushNotification,
  } = createApiApp();

  // Create HTTP server before Vite middleware so HMR (when enabled) can share port 3000
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const notifWss = new WebSocketServer({ noServer: true });
  const sessionWss = new WebSocketServer({ noServer: true });

  if (process.env.NODE_ENV !== "production") {
    const vitePkg = "vite";
    const { createServer: createViteServer } = await import(vitePkg);
    const hmrDisabled = process.env.DISABLE_HMR === "true";
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.on("upgrade", (request, socket, head) => {
    const url = request.url || "";
    if (url.includes("/ws/notifications")) {
      notifWss.handleUpgrade(request, socket, head, (ws) => {
        notifWss.emit("connection", ws, request);
      });
    } else if (url.includes("/ws/sessions/")) {
      sessionWss.handleUpgrade(request, socket, head, (ws) => {
        sessionWss.emit("connection", ws, request);
      });
    } else if (url.includes("/ws/chat/")) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    }
    // Non-SkillHub upgrades (e.g., Vite HMR) are handled by Vite's own upgrade listener
  });

  sessionWss.on("connection", (ws, request) => {
    const url = request.url || "";
    const match = url.match(/\/ws\/sessions\/([^/?]+)/);
    const sessionId = match ? match[1] : "";
    let parsedToken = "";
    try {
      const parsedUrl = new URL(url, "http://localhost");
      parsedToken = parsedUrl.searchParams.get("token") || "";
    } catch {
      parsedToken = "";
    }

    const verified = verifyJwt(parsedToken, "access");
    const authUser = verified ? userProfilesStore.get(verified.user_id) : null;
    if (!authUser) {
      ws.close(4001, "Unauthorized");
      return;
    }

    const session = dbLiveSessions.find((s) => s.id === sessionId);
    if (!session) {
      ws.close(4004, "Session not found");
      return;
    }
    if (session.is_paid && session.host_id !== authUser.id && !session.ticket_holder_ids.has(authUser.id)) {
      ws.close(4003, "Ticket required");
      return;
    }

    if (!session.participants.has(authUser.id)) {
      const role: "host" | "listener" = session.host_id === authUser.id ? "host" : "listener";
      session.participants.set(authUser.id, {
        id: `part_${authUser.id}`,
        user_id: authUser.id,
        username: authUser.username,
        name: authUser.full_name || authUser.username,
        avatar: authUser.avatar || "",
        role,
        hand_raised: false,
        is_muted: role === "listener",
        is_camera_on: role === "host" && session.media_mode === "video",
        is_screen_sharing: false,
        joined_at: new Date().toISOString(),
      });
    }

    if (!sessionSockets.has(sessionId)) {
      sessionSockets.set(sessionId, new Map());
    }
    const roomMap = sessionSockets.get(sessionId)!;
    roomMap.set(ws, authUser.id);

    broadcastSessionEvent(sessionId, {
      type: "presence_sync",
      participants: Array.from(session.participants.values()),
      joined_user_id: authUser.id,
    });

    ws.on("message", (raw) => {
      try {
        const payload = JSON.parse(raw.toString());
        const eventType = payload.type;

        if (eventType === "webrtc_offer" || eventType === "webrtc_answer" || eventType === "webrtc_ice_candidate") {
          const targetUserId = String(payload.target_user_id || "");
          if (!targetUserId) return;
          broadcastSessionEvent(
            sessionId,
            {
              type: eventType,
              from_user_id: authUser.id,
              target_user_id: targetUserId,
              sdp: payload.sdp,
              candidate: payload.candidate,
            },
            targetUserId
          );
        } else if (eventType === "media_state") {
          const p = session.participants.get(authUser.id);
          if (p && (p.role === "host" || p.role === "speaker")) {
            if (payload.is_muted !== undefined) p.is_muted = Boolean(payload.is_muted);
            if (payload.is_camera_on !== undefined) p.is_camera_on = Boolean(payload.is_camera_on);
            if (payload.is_screen_sharing !== undefined) p.is_screen_sharing = Boolean(payload.is_screen_sharing);
            broadcastSessionEvent(sessionId, {
              type: "presence_sync",
              participants: Array.from(session.participants.values()),
            });
          }
        } else if (eventType === "hand_raise") {
          const p = session.participants.get(authUser.id);
          if (p) {
            p.hand_raised = Boolean(payload.hand_raised);
            broadcastSessionEvent(sessionId, {
              type: "presence_sync",
              participants: Array.from(session.participants.values()),
            });
          }
        } else if (eventType === "stage_role_change") {
          if (session.host_id !== authUser.id) return;
          const targetId = String(payload.user_id || "");
          const newRole = payload.role === "speaker" ? "speaker" : "listener";
          const target = session.participants.get(targetId);
          if (target && target.user_id !== session.host_id) {
            target.role = newRole;
            target.hand_raised = false;
            if (newRole === "listener") {
              target.is_muted = true;
              target.is_camera_on = false;
              target.is_screen_sharing = false;
            }
            broadcastSessionEvent(sessionId, {
              type: "presence_sync",
              participants: Array.from(session.participants.values()),
            });
          }
        } else if (eventType === "chat_message") {
          const content = String(payload.content || payload.message || "").trim();
          if (!content) return;
          const msg = {
            id: `lmsg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            session_id: session.id,
            sender_id: authUser.id,
            sender_name: authUser.full_name || authUser.username,
            sender_username: authUser.username,
            sender_avatar: authUser.avatar || "",
            content,
            is_host: session.host_id === authUser.id,
            created_at: new Date().toISOString(),
          };
          session.messages.push(msg);
          broadcastSessionEvent(sessionId, { type: "chat_message", message: msg });
        }
      } catch (err) {
        console.error("LiveSession WS error:", err);
      }
    });

    ws.on("close", () => {
      roomMap.delete(ws);
      if (roomMap.size === 0) {
        sessionSockets.delete(sessionId);
      }
    });
  });

  notifWss.on("connection", (ws, request) => {
    let parsedToken = "";
    try {
      const parsedUrl = new URL(request.url || "/ws/notifications/", "http://localhost");
      parsedToken = parsedUrl.searchParams.get("token") || "";
    } catch {
      parsedToken = "";
    }

    const verified = verifyJwt(parsedToken, "access");
    const authUser = verified ? userProfilesStore.get(verified.user_id) : null;
    if (!authUser) {
      ws.close(4001, "Unauthorized");
      return;
    }

    if (!notificationSockets.has(authUser.id)) {
      notificationSockets.set(authUser.id, new Set());
    }
    const userSet = notificationSockets.get(authUser.id)!;
    userSet.add(ws);

    ws.send(JSON.stringify({
      type: "connection_established",
      user_id: authUser.id,
      unread_count: getUnreadNotificationCount(authUser.id),
      message: "Connected to SkillHub ZA real-time notifications stream.",
    }));

    ws.on("message", (raw) => {
      try {
        const payload = JSON.parse(raw.toString());
        if (payload.type === "mark_read" && payload.notification_id) {
          const notif = dbNotifications.find(
            (n) => n.id === String(payload.notification_id) && n.recipient === authUser.id
          );
          if (notif) {
            notif.is_read = true;
            notif.read = true;
          }
          pushToUserNotificationSockets(authUser.id, {
            type: "notifications_read_sync",
            notification_id: String(payload.notification_id),
            mark_all: false,
            unread_count: getUnreadNotificationCount(authUser.id),
          });
        } else if (payload.type === "mark_all_read") {
          for (const n of dbNotifications) {
            if (n.recipient === authUser.id && !n.is_read) {
              n.is_read = true;
              n.read = true;
            }
          }
          pushToUserNotificationSockets(authUser.id, {
            type: "notifications_read_sync",
            notification_id: null,
            mark_all: true,
            unread_count: 0,
          });
        }
      } catch (err) {
        console.error("Notification WS message handling error:", err);
      }
    });

    ws.on("close", () => {
      userSet.delete(ws);
      if (userSet.size === 0) {
        notificationSockets.delete(authUser.id);
      }
    });
  });

  wss.on("connection", (ws, request) => {
    const url = request.url || "";
    const match = url.match(/\/ws\/chat\/([^/?]+)/);
    const roomId = match ? match[1] : "default";
    let wsAuthUser: any = null;
    try {
      const parsedUrl = new URL(url, "http://localhost");
      const token = parsedUrl.searchParams.get("token") || "";
      const verified = verifyJwt(token, "access");
      if (verified) {
        wsAuthUser = userProfilesStore.get(verified.user_id) || null;
      }
    } catch {
      wsAuthUser = null;
    }

    if (!roomSockets.has(roomId)) {
      roomSockets.set(roomId, new Set());
    }
    const roomSet = roomSockets.get(roomId)!;
    roomSet.add(ws);

    // Send connection established confirmation
    ws.send(JSON.stringify({
      type: "connection_established",
      room_id: roomId,
      message: "Connected to SkillHub ZA real-time chat room (WebSocket)."
    }));

    ws.on("message", (data) => {
      try {
        const payload = JSON.parse(data.toString());
        const eventType = payload.type || "chat_message";

        if (eventType === "chat_message" || eventType === "send_offer" || eventType === "share_service" || eventType === "schedule_call") {
          const content = payload.message || payload.content || "";
          const msgType = payload.message_type || (eventType === "send_offer" ? "offer" : eventType === "share_service" ? "service_share" : eventType === "schedule_call" ? "call_invite" : "text");
          const metadata = payload.metadata || {};

          const senderObj = wsAuthUser
            ? {
                id: wsAuthUser.id,
                username: wsAuthUser.username,
                full_name: wsAuthUser.full_name || wsAuthUser.username,
                avatar: wsAuthUser.avatar || null,
              }
            : payload.sender || {
                id: "usr_thando_808",
                username: "thando_dev",
                full_name: "Thando Mzobe",
                avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80",
              };

          const broadcastMsg = {
            id: payload.id || `ws_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            room_id: roomId,
            content,
            text: content,
            message: content,
            message_type: msgType,
            delivery_status: "delivered",
            metadata,
            sender: senderObj,
            is_read: false,
            timestamp: payload.timestamp || new Date().toISOString()
          };

          // Save to in-memory persistence array
          dbChatMessages.push(broadcastMsg);

          // Update room updated_at and trigger real-time notifications for recipients
          const r = dbRooms.find(rm => rm.id === roomId);
          if (r) {
            r.updated_at = broadcastMsg.timestamp;
            const preview = content.length > 120 ? `${content.slice(0, 117)}...` : (content || "Sent you a message.");
            const senderName = senderObj.full_name || senderObj.username || "Member";
            for (const participant of r.participants) {
              if (participant.id !== senderObj.id) {
                createAndPushNotification({
                  recipientId: participant.id,
                  actor: senderObj,
                  notificationType: "message",
                  title: `New message from ${senderName}`,
                  message: preview,
                  actionUrl: "messages",
                  metadata: {
                    room_id: r.id,
                    message_id: broadcastMsg.id,
                    sender_username: senderObj.username,
                  },
                });
              }
            }
          }

          // Broadcast to all sockets in this room
          for (const client of roomSet) {
            if (client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify({
                type: "chat_message",
                ...broadcastMsg
              }));
            }
          }
        } else if (eventType === "typing") {
          // Broadcast typing to other clients in room
          for (const client of roomSet) {
            if (client !== ws && client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify({
                type: "typing",
                room_id: roomId,
                username: payload.username || "Member",
                is_typing: Boolean(payload.is_typing)
              }));
            }
          }
        } else if (eventType === "message_read") {
          const messageIds: string[] = Array.isArray(payload.message_ids) ? payload.message_ids : [];
          // Update in-memory DB status
          dbChatMessages.forEach(m => {
            if (m.room_id === roomId && (messageIds.length === 0 || messageIds.includes(m.id))) {
              m.delivery_status = 'read';
              m.is_read = true;
            }
          });

          // Broadcast read receipt to all sockets in room
          for (const client of roomSet) {
            if (client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify({
                type: "message_read",
                room_id: roomId,
                message_ids: messageIds,
                reader_username: payload.reader_username || "Member"
              }));
            }
          }
        } else if (eventType === "update_offer_status") {
          const { message_id, status: newStatus } = payload;
          const targetMsg = dbChatMessages.find(m => m.id === message_id);
          if (targetMsg) {
            if (!targetMsg.metadata) targetMsg.metadata = {};
            if ((targetMsg.metadata as any).offer) {
              (targetMsg.metadata as any).offer.status = newStatus;
            }
            (targetMsg.metadata as any).status = newStatus;

            for (const client of roomSet) {
              if (client.readyState === WebSocket.OPEN) {
                client.send(JSON.stringify({
                  type: "offer_status_updated",
                  room_id: roomId,
                  message_id,
                  status: newStatus,
                  metadata: targetMsg.metadata
                }));
              }
            }
          }
        }
      } catch (err) {
        console.error("WebSocket message handling error:", err);
      }
    });

    ws.on("close", () => {
      roomSet.delete(ws);
      if (roomSet.size === 0) {
        roomSockets.delete(roomId);
      }
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server and WebSockets running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.NETLIFY && !process.env.AWS_LAMBDA_FUNCTION_NAME && !process.env.LAMBDA_TASK_ROOT && process.env.DISABLE_AUTO_START !== "true") {
  startServer();
}
