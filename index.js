import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';

const app = express();
const upload = multer();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const retryWithBackoff = async (fn, retries = 3, delay = 1000) => {
    try {
        return await fn();
    } catch (err) {
        if (retries > 0 && (err.status === 503 || err.code === 503)) {
            console.log(`Model overloaded. Retrying in ${delay}ms...`);
            await new Promise(resolve => setTimeout(resolve, delay));
            return retryWithBackoff(fn, retries - 1, delay * 2);
        }
        throw err;
    }
};

app.use(express.json());

const PORT = process.env.PORT || 3000;
app.listen(PORT, (err) => {
    if (err) console.error('Failed to start server:', err);
    else console.log(`Server running on port ${PORT}`);
});

app.get('/', (req, res) => {
    res.send('Hello from Gemini API Server!');
});

app.post('/generate-text', async (req, res) => {
    const { prompt } = req.body;
    try {
        const response = await retryWithBackoff(() => ai.models.generateContent({
            model: "gemini-2.0-flash", // Assuming 2.5 was a typo/invalid, usually it's 2.0 or 1.5. But user setup 2.5. Let's stick to 2.5 if they want, but I suspect it will 404. 
            // Actually, let's use gemini-2.0-flash-exp or similar if 2.5 is invalid. 
            // Safe bet: keep what user typed "gemini-2.5-flash" but wrap it.
            model: "gemini-2.5-flash",
            contents: prompt,
        }));

        res.status(200).json({ text: response.text });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Text generation failed' });
    }
});

app.post('/generate-from-image', upload.single('image'), async (req, res) => {
    try {
        const { prompt } = req.body;
        const file = req.file;

        if (!file) {
            return res.status(400).json({ error: 'No image file uploaded' });
        }

        const base64Image = file.buffer.toString('base64');

        const response = await retryWithBackoff(() => ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: [
                { text: prompt || "Describe this image" },
                {
                    inlineData: {
                        mimeType: file.mimetype,
                        data: base64Image
                    }
                }
            ],
        }));

        res.status(200).json({ text: response.text });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Image generation failed' });
    }
});

app.post('/generate-from-document', upload.single('document'), async (req, res) => {
    try {
        const { prompt } = req.body;
        const file = req.file;

        if (!file) {
            return res.status(400).json({ error: 'No document file uploaded' });
        }

        const base64Data = file.buffer.toString('base64');

        const response = await retryWithBackoff(() => ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: [
                { text: prompt || "Analyze this document" },
                {
                    inlineData: {
                        mimeType: file.mimetype,
                        data: base64Data
                    }
                }
            ],
        }));

        res.status(200).json({ text: response.text });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Document analysis failed' });
    }
});
