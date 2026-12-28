# Delta

## Overview

Delta is a stock market simulation for classrooms and educational events. Participants buy and sell stocks with virtual money in a market run by an administrator.

The administrator creates the stocks, sets prices, and publishes market news. Participants use this information to make trading decisions. No real money or real-market data is used.

## Features

- **Live trading:** Buy and sell stocks and see price updates in real time.
- **Portfolio tracking:** View your stocks, cash balance, and trade history.
- **Quick loans:** Borrow when cash is low, track the time remaining, and repay early from the Loans tab.
- **Market charts:** Follow stock prices and their history.
- **Market news:** Read news and events published by the administrator.
- **Admin controls:** Manage stocks, change prices, publish news, and open or close trading.
- **Activity tracking:** View participants, trades, and market analytics.
- **Separate access:** Participants and administrators have their own dashboards.

## Loan rules and scoring

Participants can borrow any amount from $0.01 to $3,000 at any cash balance while trading is open. One loan may be outstanding at a time. Administrators set the interest rate in Overview. It starts at 10% and applies to new loans. The Loans tab shows the full cost before confirmation.

In-app reminders appear every five trading minutes. Delta collects the full payment from cash after 15 minutes of open trading. If cash is short, the loan becomes overdue. Trading and manual repayment remain available. Every 15 overdue minutes Delta retries collection at the current amount. Each failed retry doubles only the interest. For a $1,000 loan at 10%, a missed deadline leaves $1,100 due. Failed retries at minutes 30 and 45 bring the debt to $1,200 and $1,400 respectively. Closing the market pauses the clock. Signing out does not.

The highest net worth wins. Net worth equals cash plus holdings at live prices minus outstanding principal and interest. Analytics reports outstanding and overdue balances, repayments and interest collected.

## Dividends

In **Admin → Stocks**, enter a dollar amount per share and select **Send dividend**. For example, 20 shares at $0.25 add $5.00 to cash and net worth. Holders receive an in-app notice, including on their next sign-in if they were offline. Dividends leave the stock price and trade counts unchanged. They can be sent while trading is open or paused, until Market End.

## Market volatility

In **Admin → Overview**, set volatility from 0% to 100% in steps of 0.01%. The default is 10%. A lower limit takes effect immediately. Zero restores the base price and disables demand adjustments. Re-enabling volatility uses trades still within the rolling window.

Each stock counts the last 60 seconds of open trading. An online participant who bought more shares than they sold counts as one buyer, and a net seller counts as one seller. A flat position change contributes zero. Multiple tabs count once. At least three online participants must have a nonzero net change in that stock.

The target adjustment equals volatility multiplied by the difference between buyer and seller counts, divided by all online participants. At 10% volatility with 6 buyers, 2 sellers and 10 online, a $100 base targets $104. Adjustments move toward their targets over about ten one-second ticks. They return toward zero as trades expire. Closing pauses the demand clock while scheduled development prices continue. Market End freezes the final market price.

Admins see both base and market prices. Orders, charts, net worth and performance cards use market prices. Run one backend process per competition so every participant shares the same connected roster and pricing clock.

## Ending a competition

**Close market** pauses trading and the loan clock. **Market End** in the admin overview is permanent after confirmation. It stops signups and trading, freezes prices at their current values, collects loan payments already due and saves each participant’s result. The market cannot reopen. Run a single backend process per competition so the order queue and price scheduler share the same cutoff.

Participants see a private performance card when the competition ends or when they next sign in. They can reopen it with **View performance card**. Administrators can select **Performance card** under **Participants**. Both views download a 1200 × 1500 PNG. Profit or loss uses the $3,000 starting balance. Total traded adds the dollar value of all buys and sells. The end date on the card uses UTC.

## Development price targets

Choose a target and speed for each affected stock when drafting or editing a development. Immediate takes 10 seconds, Fast takes 30 seconds, Normal takes 90 seconds and Slow takes 150 seconds. Normal is the default for existing drafts.

Publication starts a randomized path from each current base price. The server saves that path and broadcasts a shared batch of prices every second, independent of whether orders are open. A newer target replaces the current move. Withdrawing or deleting a development stops its unfinished moves at the current base prices.

In Overview, select a stock, enter a target or use the step buttons, choose a pace and apply the move. The controls on the Stocks page still adjust prices instantly. Publish next uses the oldest unpublished draft, including withdrawn drafts. Current targets shows the last published development still on the wire and the targets it had at publication. Editing its targets takes effect on republication.

Charts show the last 10 minutes by default, with 20-minute, 40-minute, 1-hour and 2-hour ranges. Chart returns use the selected period. Board changes use the opening price. The floor display flashes the direction of the latest tick.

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
