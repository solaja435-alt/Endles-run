const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score-value');
const distanceEl = document.getElementById('distance-value');
const highScoreEl = document.getElementById('highscore-value');
const speedDisplay = document.getElementById('speed-value');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayMessage = document.getElementById('overlay-message');
const overlayButton = document.getElementById('overlay-button');
const levelSelect = document.getElementById('level-select');

let width = 1000;
let selectedLevel = 1;

function getBaseSpeed(level) {
    return 6 + (level - 1) * 1.5;
}

levelSelect.addEventListener('change', () => {
    selectedLevel = Number(levelSelect.value) || 1;
    speedDisplay.textContent = Math.round(getBaseSpeed(selectedLevel));
});

let highScore = Number(localStorage.getItem('subwayRunnerHighScore')) || 0;
let height = 620;
let devicePixelRatio = window.devicePixelRatio || 1;

let gameState = 'start';
let score = 0;
let distance = 0;
let speed = 6;
let gravity = 0.9;
let player;
let floorY;
let obstacles = [];
let coins = [];
let cloudParticles = [];
let keys = { ArrowUp: false, Space: false, ArrowDown: false };
let lastObstacleTime = 0;
let lastCoinTime = 0;

const images = {};

function resizeCanvas() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * devicePixelRatio;
    canvas.height = height * devicePixelRatio;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    floorY = height - 120;
}

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

class Player {
    constructor() {
        this.width = 80;
        this.height = 100;
        this.x = 140;
        this.y = floorY - this.height;
        this.velocityY = 0;
        this.onGround = true;
        this.color = '#ffec99';
        this.jumpPower = 18;
        this.ducking = false;
        this.step = 0;
        this.bob = 0;
    }

    update(deltaTime) {
        if ((keys.ArrowUp || keys.Space) && this.onGround) {
            this.velocityY = -this.jumpPower;
            this.onGround = false;
            keys.ArrowUp = false;
            keys.Space = false;
        }

        this.velocityY += gravity;
        this.y += this.velocityY;

        if (this.y >= floorY - this.height) {
            this.y = floorY - this.height;
            this.velocityY = 0;
            this.onGround = true;
        }

        this.ducking = keys.ArrowDown && this.onGround;
        if (this.ducking) {
            this.height = 60;
        } else {
            this.height = 100;
        }

        const running = this.onGround && !this.ducking;
        if (running) {
            this.step += deltaTime * 0.015 * (speed / 6);
            this.bob = Math.sin(this.step * 2) * 4;
        } else if (!this.onGround) {
            this.bob = 0;
        } else {
            this.bob *= 0.92;
        }
    }

    draw() {
        const centerX = this.x + this.width / 2;
        const headRadius = 18;
        const headY = this.y + headRadius + this.bob;
        const bodyWidth = 24;
        const bodyHeight = this.ducking ? 28 : 40;
        const bodyTop = this.y + headRadius + 10 + this.bob;
        const legY = bodyTop + bodyHeight;
        const footLength = this.ducking ? 16 : 22;
        const swing = Math.sin(this.step);
        const armOffset = this.ducking ? 0.26 : 0.5;
        const legOffset = this.ducking ? 0.1 : 0.7;
        const armSwing = this.ducking ? 0.5 : swing * armOffset;
        const legSwing = this.ducking ? -0.2 : swing * legOffset;

        ctx.save();

        // head
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(centerX, headY, headRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#343a40';
        ctx.beginPath();
        ctx.arc(centerX - 6, headY - 2, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(centerX + 6, headY - 2, 3, 0, Math.PI * 2);
        ctx.fill();

        // body
        ctx.fillStyle = '#343a40';
        ctx.fillRect(centerX - bodyWidth / 2, bodyTop, bodyWidth, bodyHeight);

        // jacket detail
        ctx.fillStyle = '#74c0fc';
        ctx.fillRect(centerX - 6, bodyTop + 6, 12, bodyHeight - 10);

        // arms
        ctx.strokeStyle = '#343a40';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        const armY = bodyTop + 10;
        ctx.beginPath();
        ctx.moveTo(centerX - bodyWidth / 2, armY);
        ctx.lineTo(centerX - bodyWidth / 2 - 18, armY + (this.ducking ? 20 : 10 + armSwing * 20));
        ctx.moveTo(centerX + bodyWidth / 2, armY);
        ctx.lineTo(centerX + bodyWidth / 2 + 18, armY + (this.ducking ? 18 : 16 - armSwing * 20));
        ctx.stroke();

        // legs
        ctx.beginPath();
        const leftLegX = centerX - bodyWidth / 2 + 4;
        const rightLegX = centerX + bodyWidth / 2 - 4;
        ctx.moveTo(leftLegX, legY);
        ctx.lineTo(leftLegX - 6, legY + footLength + legSwing * 12);
        ctx.moveTo(rightLegX, legY);
        ctx.lineTo(rightLegX + 10, legY + footLength - legSwing * 12);
        ctx.stroke();

        ctx.restore();
    }
}

class Obstacle {
    constructor() {
        this.width = 72;
        this.height = 72;
        this.x = width + 60;
        this.y = floorY - this.height;
        this.color = '#fa5252';
    }

    update() {
        this.x -= speed;
    }

    draw() {
        ctx.save();
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, this.width, this.height);
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(this.x + 16, this.y + 12, 40, 16);
        ctx.fillRect(this.x + 16, this.y + 36, 40, 16);
        ctx.restore();
    }
}

class Coin {
    constructor() {
        this.radius = 18;
        this.x = width + 40;
        this.y = floorY - 180 - Math.random() * 80;
        this.color = '#ffec99';
    }

    update() {
        this.x -= speed;
    }

    draw() {
        ctx.save();
        ctx.beginPath();
        ctx.fillStyle = this.color;
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d97706';
        ctx.font = 'bold 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', this.x, this.y);
        ctx.restore();
    }
}

class Cloud {
    constructor() {
        this.x = width + Math.random() * 200;
        this.y = Math.random() * 130 + 20;
        this.speed = Math.random() * 0.8 + 0.4;
        this.size = Math.random() * 30 + 40;
    }

    update() {
        this.x -= this.speed;
        if (this.x + this.size < 0) {
            this.x = width + Math.random() * 100;
            this.y = Math.random() * 130 + 20;
        }
    }

    draw() {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.ellipse(this.x, this.y, this.size, this.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

function updateHighScoreDisplay() {
    highScoreEl.textContent = highScore.toString().padStart(5, '0');
}

function saveHighScore() {
    const currentDistance = Math.floor(distance);
    if (currentDistance > highScore) {
        highScore = currentDistance;
        localStorage.setItem('subwayRunnerHighScore', highScore);
        updateHighScoreDisplay();
    }
}

function resetGame() {
    score = 0;
    distance = 0;
    selectedLevel = Number(levelSelect.value) || 1;
    speed = getBaseSpeed(selectedLevel);
    obstacles = [];
    coins = [];
    cloudParticles = Array.from({ length: 6 }, () => new Cloud());
    player = new Player();
    lastObstacleTime = performance.now();
    lastCoinTime = performance.now();
}

function spawnObstacle() {
    const now = performance.now();
    if (now - lastObstacleTime > 1300 - Math.min(score * 8, 700)) {
        obstacles.push(new Obstacle());
        lastObstacleTime = now;
    }
}

function spawnCoin() {
    const now = performance.now();
    if (now - lastCoinTime > 900) {
        coins.push(new Coin());
        lastCoinTime = now;
    }
}

function updateGame(deltaTime) {
    player.update(deltaTime);

    obstacles.forEach((obstacle) => obstacle.update());
    coins.forEach((coin) => coin.update());
    cloudParticles.forEach((cloud) => cloud.update());

    obstacles = obstacles.filter((obstacle) => obstacle.x + obstacle.width > -50);
    coins = coins.filter((coin) => coin.x + coin.radius > -20);

    obstacles.forEach((obstacle) => {
        if (
            player.x < obstacle.x + obstacle.width - 12 &&
            player.x + player.width - 12 > obstacle.x &&
            player.y < obstacle.y + obstacle.height - 10 &&
            player.y + player.height - 10 > obstacle.y
        ) {
            endGame();
        }
    });

    coins.forEach((coin, index) => {
        const dx = player.x + player.width / 2 - coin.x;
        const dy = player.y + player.height / 2 - coin.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance < coin.radius + 24) {
            score += 15;
            coins.splice(index, 1);
        }
    });

    distance += speed * deltaTime * 0.016;
    score += Math.floor(deltaTime * 0.02);
    const currentBaseSpeed = getBaseSpeed(selectedLevel);
    speed = currentBaseSpeed + Math.min(distance * 0.007, 12);

    if (score > 999999) score = 999999;
}

function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#3a7bd5');
    gradient.addColorStop(1, '#00d2ff');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    cloudParticles.forEach((cloud) => cloud.draw());

    // Road
    ctx.fillStyle = '#1f2a38';
    ctx.fillRect(0, floorY, width, height - floorY);
    ctx.fillStyle = '#2f3f53';
    for (let i = 0; i < 8; i++) {
        ctx.fillRect(i * 140 + (performance.now() * 0.12 % 140), floorY + 28, 80, 8);
    }

    // Side rails
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, floorY, width, 14);
}

function drawGame() {
    drawBackground();

    obstacles.forEach((obstacle) => obstacle.draw());
    coins.forEach((coin) => coin.draw());
    player.draw();
}

let lastTime = 0;
function gameLoop(timestamp) {
    const deltaTime = timestamp - lastTime;
    lastTime = timestamp;

    ctx.clearRect(0, 0, width, height);

    if (gameState === 'playing') {
        spawnObstacle();
        spawnCoin();
        updateGame(deltaTime);
        drawGame();
        scoreEl.textContent = score.toString().padStart(5, '0');
        distanceEl.textContent = Math.floor(distance).toString().padStart(4, '0');
        speedDisplay.textContent = Math.round(speed);
    }

    requestAnimationFrame(gameLoop);
}

function startGame() {
    resetGame();
    overlay.classList.add('hidden');
    gameState = 'playing';
    lastTime = performance.now();
}

function endGame() {
    if (gameState !== 'playing') return;
    saveHighScore();
    gameState = 'ended';
    overlayTitle.textContent = 'Game Over';
    overlayMessage.textContent = `Distance: ${Math.floor(distance)}m • Best: ${highScore.toLocaleString()}m`;
    overlayButton.textContent = 'Play Again';
    overlay.classList.remove('hidden');
}

function showStartScreen() {
    overlayTitle.textContent = 'Subway Runner';
    overlayMessage.textContent = 'Use Arrow Up or Space to jump. Arrow Down to slide. Collect coins and avoid obstacles!';
    overlayButton.textContent = 'Start Running';
    overlay.classList.remove('hidden');
}

function handleKeyDown(event) {
    if (event.code === 'ArrowUp' || event.code === 'Space') {
        keys.ArrowUp = true;
        if (gameState === 'start') startGame();
        event.preventDefault();
    }
    if (event.code === 'ArrowDown') {
        keys.ArrowDown = true;
    }
    if (event.code === 'KeyR' && gameState === 'ended') {
        startGame();
    }
}

function handleKeyUp(event) {
    if (event.code === 'ArrowUp' || event.code === 'Space') {
        keys.ArrowUp = false;
    }
    if (event.code === 'ArrowDown') {
        keys.ArrowDown = false;
    }
}

function handleTouchStart() {
    if (gameState === 'start') startGame();
    keys.Space = true;
}

function handleTouchEnd() {
    keys.Space = false;
}

window.addEventListener('resize', resizeCanvas);
window.addEventListener('keydown', handleKeyDown);
window.addEventListener('keyup', handleKeyUp);
canvas.addEventListener('touchstart', handleTouchStart);
canvas.addEventListener('touchend', handleTouchEnd);
overlayButton.addEventListener('click', startGame);

resizeCanvas();
resetGame();
updateHighScoreDisplay();
showStartScreen();
requestAnimationFrame(gameLoop);
