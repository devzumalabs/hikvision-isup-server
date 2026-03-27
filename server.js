const express = require('express');
const bodyParser = require('body-parser');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 8888;

// PostgreSQL connection
const db = new Pool({
  connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
    });

    // Create table if not exists
    db.query(`
      CREATE TABLE IF NOT EXISTS access_logs (
          id SERIAL PRIMARY KEY,
              device_id TEXT,
                  event_time TEXT,
                      event_type TEXT,
                          verify_mode TEXT,
                              serial_no INTEGER,
                                  raw_event JSONB,
                                      created_at TIMESTAMP DEFAULT NOW()
                                        )
                                        `).then(() => console.log('Table ready'))
                                          .catch(err => console.error('Table creation error:', err.message));

                                          // Handle any content type
                                          app.use(bodyParser.text({ type: '*/*', limit: '5mb' }));

                                          // Receive Hikvision ISUP events
                                          app.post('/', async (req, res) => {
                                            const raw = req.body;

                                              // Extract JSON from multipart ISUP body
                                                const matches = raw.match(/{[\s\S]*?}\s*(?=(--MIME|$))/);
                                                  if (!matches) return res.status(400).send('No valid JSON found');

                                                    try {
                                                        const event = JSON.parse(matches[0].trim());
                                                            const { deviceID, dateTime, eventType, AccessControllerEvent } = event;

                                                                if (!AccessControllerEvent) return res.status(200).send('No action taken');

                                                                    const verifyMode = AccessControllerEvent.currentVerifyMode || 'unknown';
                                                                        const serialNo = AccessControllerEvent.serialNo || 0;

                                                                            await db.query(
                                                                                  `INSERT INTO access_logs (device_id, event_time, event_type, verify_mode, serial_no, raw_event)
                                                                                         VALUES ($1, $2, $3, $4, $5, $6)`,
                                                                                               [deviceID, dateTime, eventType, verifyMode, serialNo, JSON.stringify(event)]
                                                                                                   );

                                                                                                       console.log(`Event logged: ${eventType} - ${dateTime} - Device: ${deviceID}`);
                                                                                                           res.status(200).send('OK');
                                                                                                             } catch (err) {
                                                                                                                 console.error('Error:', err.message);
                                                                                                                     res.status(400).send('Error processing event');
                                                                                                                       }
                                                                                                                       });
                                                                                                                       
                                                                                                                       // Get latest 50 events (for Odoo or any client)
                                                                                                                       app.get('/eventos', async (req, res) => {
                                                                                                                         try {
                                                                                                                             const result = await db.query(
                                                                                                                                   'SELECT * FROM access_logs ORDER BY created_at DESC LIMIT 50'
                                                                                                                                       );
                                                                                                                                           res.json(result.rows);
                                                                                                                                             } catch (err) {
                                                                                                                                                 res.status(500).json({ error: err.message });
                                                                                                                                                   }
                                                                                                                                                   });
                                                                                                                                                   
                                                                                                                                                   // Health check
                                                                                                                                                   app.get('/', (req, res) => {
                                                                                                                                                     res.send('Hikvision ISUP Server running');
                                                                                                                                                     });
                                                                                                                                                     
                                                                                                                                                     app.listen(PORT, () => {
                                                                                                                                                       console.log(`Server listening on port ${PORT}`);
                                                                                                                                                       });
