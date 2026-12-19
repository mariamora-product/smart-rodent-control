# Smart Rodent Control

[![CI](https://github.com/mariamora-product/smart-rodent-control/actions/workflows/ci.yml/badge.svg)](https://github.com/mariamora-product/smart-rodent-control/actions/workflows/ci.yml)
![React 19](https://img.shields.io/badge/React-19-0c2340) ![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-0c2340) ![Tailwind v4](https://img.shields.io/badge/Tailwind-v4-0c2340) ![MapLibre 5](https://img.shields.io/badge/MapLibre-5-0c2340)

> Independent AI Lab project by María Mora, Lead Product Designer. [Read the case study](https://mariamoragarcia.com/lab/smart-rodent-control).

A working prototype of a geospatial operations product for municipal pest-control teams. It connects a **supervisor console** (desktop) with a **field app** for the operators who visit the bait stations, through one shared set of work orders.

It is set in **Antwerp** and combines a simulated network of smart bait stations with public rat-control records from the Flanders Environment Agency (VMM, CC0). It is not a City of Antwerp service and makes no claims about real deployments.

![Supervisor console: station map, attention queue and KPIs with their source](docs/console.jpg)

## Live

- Supervisor console: https://smart-rodent-control.netlify.app
- Field app (mobile): https://smart-rodent-control.netlify.app/field.html

## Run it locally

```bash
npm install
npm run dev        # http://localhost:5173
```

## How it was built

I designed Smart Rodent Control and directed its build with Claude (Anthropic) as an AI development tool. I defined the requirements, the business rules and the acceptance criteria. Claude wrote the code.
