No-PHP weekly update (GitHub Actions + GitHub Pages) – all free
1. Create a GitHub account/repository (public, e.g. "renew-cor-members") and upload everything in this folder (keep the folder structure, incl. .github).
2. Repository > Settings > Pages > Source: "Deploy from a branch" > main / root > Save.
3. Repository > Actions > "Update Renew Europe CoR members" > Run workflow (first fill). It then runs every Monday automatically.
4. In the map code set:  var DATA_URL = "https://YOUR-USER.github.io/renew-cor-members/members.json";
