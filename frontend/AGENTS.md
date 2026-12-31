# Frontend

- Use React, TypeScript, Material UI and React Router. Lazy-load pages from src/App.tsx.
- Use PascalCase for component folders and files. Keep route pages in src/pages, following src/pages/Landing/Landing.tsx. Group protected fridge pages under src/pages/Fridges with FridgeLayout. Keep related files together in the component folder.
- Place reusable components in src/components/Shared. Keep page-specific validation, API calls and outcomes in the page. AuthForm owns the shared credential inputs and submission state.
- Use router links for internal navigation. Keep /landing as the fallback and /signup as the registration route.
- Use relative /api paths through the development proxy. Only requests triggered by explicit user actions may renew sessions.
- Preserve mobile layouts, keyboard navigation, accessible labels and feedback. Test user interactions in test/ with Vitest and Testing Library.
