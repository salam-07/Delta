# Delta

## Overview

Delta is a stock market simulation for classrooms and educational events. Participants buy and sell stocks with virtual money in a market run by an administrator.

The administrator creates the stocks, sets prices, and publishes market news. Participants use this information to make trading decisions. No real money or real-market data is used.

## Features

- **Live trading:** Buy and sell stocks and see price updates in real time.
- **Portfolio tracking:** View your stocks, cash balance, and trade history.
- **Market charts:** Follow stock prices and their history.
- **Market news:** Read news and events published by the administrator.
- **Admin controls:** Manage stocks, change prices, publish news, and open or close trading.
- **Activity tracking:** View participants, trades, and market analytics.
- **Separate access:** Participants and administrators have their own dashboards.

## Mission / Purpose

Delta helps people learn how markets work through practice. It gives participants a place to explore investing, understand risk, and see how news can affect their decisions without risking real money.

Educators can shape the market around their lessons and run trading competitions that make financial education more engaging and accessible.

## Tech Stack / Technical Details

- **Frontend:** React and Vite, with Tailwind CSS and daisyUI for styling.
- **Navigation and data:** React Router, Zustand, and Axios.
- **Charts and visuals:** Recharts, GSAP, and OGL.
- **Backend:** Node.js and Express.
- **Database:** MongoDB with Mongoose.
- **Live updates:** Socket.IO connects the server and browser.
- **Login:** JWT cookies for login sessions and bcryptjs for password hashing.

The code is split into `frontend/` and `backend/`. The frontend shows the participant and admin screens. The backend handles accounts, trades, market data, and admin actions through an API. Most of the application is written in JavaScript and JSX.
