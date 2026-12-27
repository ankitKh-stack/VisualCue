# "Last worked on" dates

Every build asks GitHub when each Project's `repo` was last pushed to. The site is built on every push to `main` and once a day.

Public repos need no setup if their Project file has `showCodeLink: true`. Private repos need the key below. Without it, or once it expires, those Projects show no date, the build log says which Project files are affected, and the site still publishes.

**This repo is public, so anyone can read the `repo` line in a Project file**, even though the site and the build log never show it. If a private repo's name must stay secret, leave `repo` out: its Project then shows no date. Deleting the line later does not remove it from the history on GitHub.

If you rename or move a repo, its date keeps working. Still update `repo` in the Project file, because the build keeps only the name written there off the site.

## Create the key

1. On GitHub, open your profile picture > **Settings** > **Developer settings** > **Personal access tokens** > **Fine-grained tokens** > **Generate new token**.
2. Name it, and choose an expiration date. Put that date in your calendar.
3. Under **Repository access**, choose **Only select repositories** and pick only the private repos that have a Project here.
4. Under **Permissions**, give it the repository permission **Metadata: Read-only** and nothing else.
5. Generate it and copy it. GitHub shows it only once.

## Store the key

1. In the VisualCue repo, open **Settings** > **Secrets and variables** > **Actions** > **New repository secret**.
2. Name it `LAST_PUSH_KEY`, paste the key, and save. Never put the key in a file in this repo.
3. Open **Actions** > **Publish** > **Run workflow** to use it now.

## Replace the key

Create a new key as above. In the same secrets page, edit `LAST_PUSH_KEY` and paste the new key. Run **Publish** again, check that the dates are back, then delete the old key.

To show a new private Project's date, edit the key and add its repo to the selected repositories.

## If the dates stop changing

GitHub turns off daily builds in a public repo after 60 days without activity in it. Work in your other repos does not count.

To turn them back on, open **Actions** > **Publish** and choose **Enable workflow**, then **Run workflow** to refresh the dates at once.

## Another address

The build asks `https://api.github.com`. Set the environment variable `GITHUB_API_URL` to ask somewhere else, as the tests do.
