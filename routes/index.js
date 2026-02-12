const express = require('express');
const router = express.Router();
const gameController = require('../controllers/gameController');

// Landing Page
router.get('/', gameController.getLanding);

// Game Logic
router.post('/start-game', gameController.startGame);
router.get('/game', gameController.getGame);

// Interaction
router.post('/flip-card', gameController.flipCard);
router.post('/ai-turn', gameController.aiTurn);

// Results
router.get('/result', gameController.getResult);

module.exports = router;
