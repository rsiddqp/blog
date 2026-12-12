# Build a Minimal Google Drive-Powered Blog Website

Build a simple, elegant blog website hosted on GitHub Pages, where Google Drive acts as the sole content management system.

## Core Concept

I want to manage my entire blog simply by managing files in a designated Google Drive folder.

I should never need to log into a CMS, edit website code, create Markdown files, manage a database, or manually publish articles.

My workflow should be:

1. Create a new Google Doc.
2. Add a title and write the article, including images and supported Google Docs formatting.
3. Save the document in my designated Google Drive blog folder.
4. The system automatically detects the document and publishes it as a blog article.
5. The website automatically displays the article with its title, publication date and reading experience.

Google Drive is the single source of truth.

## 1. Google Drive Integration

Create a lightweight Google Apps Script automation that monitors a designated Google Drive folder.

Requirements:

- Detect newly created Google Docs.
- Detect modified documents and update their corresponding blog articles.
- Detect deleted documents and remove their corresponding blog articles from the website.
- Detect renamed documents and update the article title and URL slug accordingly.
- Automatically extract document content and formatting.
- Extract embedded images and upload them to the website repository.
- Preserve headings, paragraphs, lists, hyperlinks, blockquotes and images wherever possible.
- Automatically generate publication timestamps and updated timestamps.
- Avoid creating duplicate articles when scanning repeatedly.

Use a scheduled trigger, ideally every 15 minutes.

The system should reconcile the complete contents of the designated Drive folder against the published articles, rather than relying exclusively on individual file creation events.

## 2. Website Design

Create a minimal, elegant editorial blog.

The website should have only the essential features.

### Homepage

- Website title and a short description.
- A clean list of published articles.
- Articles displayed in reverse chronological order.
- Each article preview displays:
  - Article title.
  - Short content excerpt.
  - Publication date.
  - Reading time.
  - Optional thumbnail.
- Simple search functionality to find articles by title or content.
- Simple navigation between articles.
- A clean, unobtrusive footer.

### Individual Article Pages

Every Google Doc should automatically become an individual article page.

Include:

- Large, readable article title.
- Publication date.
- Last updated date, when applicable.
- Estimated reading time.
- Optional featured image.
- Properly formatted article content.
- Responsive images.
- Readable typography and comfortable line spacing.
- Table of contents for longer articles.
- Previous and next article navigation.
- Back to homepage navigation.
- Shareable article URL.

### Reading Experience

Prioritize comfortable reading.

Include:
- Adjustable font size.
- Light and dark reading themes.
- Comfortable content width.
- Clear heading hierarchy.
- Minimal distractions.
- Responsive mobile reading experience.
- Reading progress indicator.

## 3. Technical Architecture

Keep the architecture deliberately simple.

- Website: Astro or lightweight static HTML/CSS/JavaScript.
- Hosting: GitHub Pages.
- Automation: Google Apps Script.
- Source content: Google Docs.
- Publishing: GitHub API.
- Images: Stored in the GitHub repository alongside generated article content.

No database.

No traditional CMS.

No WordPress.

No headless CMS.

No paid automation platforms.

No separate administrative dashboard.

No manual Markdown editing.

The website should be statically generated and deployed through GitHub Pages.

## 4. Synchronization and Publishing Logic

Google Drive must always remain the source of truth.

Implement the following behaviour:

| Google Drive action | Website behaviour |
|---|---|
| Create Google Doc | Publish new article |
| Edit Google Doc | Update existing article |
| Rename Google Doc | Update article title and slug |
| Delete Google Doc | Remove article from website |
| Add image to Doc | Update article images |
| Remove image from Doc | Remove obsolete image references |
| No changes | Do nothing |

Use Google Drive file IDs as the permanent identifiers for synchronization, not document titles.

Ensure that deleting a document also removes its generated content and any article-specific images that are no longer needed.

## 5. Important Publishing Considerations

- Only process Google Docs inside the designated folder.
- Ignore unrelated files and folders.
- Do not require special document naming conventions.
- Use the Google Doc title as the article title.
- Generate URL-friendly slugs automatically.
- Use the document creation date as the initial publication date.
- Preserve the original publication date when an existing document is edited.
- Record the last modified date separately.
- Generate an excerpt automatically from the article content.
- Calculate estimated reading time automatically.
- Ensure that all published content is publicly accessible through the blog.

## 6. Expected User Experience

The finished system should work like this:

I open Google Drive.

I create a Google Doc titled "Understanding Artificial Intelligence".

I write my article, insert images and format it however I like.

I save it in my designated blog folder.

Within approximately 15 minutes, the website automatically displays:

- A new article on the homepage.
- A dedicated article URL.
- The correct title and timestamps.
- Properly formatted text and images.
- Reading time and navigation features.

If I subsequently edit the Google Doc, the website updates.

If I delete the Google Doc, the article disappears from the website.

**The website should essentially be a live, automatically synchronized public representation of my Google Drive blog folder.**

## 7. Development Approach

Do not build unnecessary infrastructure.

Start with the smallest working implementation:

1. Create the basic blog website with a homepage and individual article pages.
2. Build Google Apps Script to read and convert Google Docs.
3. Connect Apps Script to GitHub to publish generated content and images.
4. Implement automatic synchronization, including updates, renames and deletions.
5. Test the entire workflow using a few sample Google Docs.

Prioritize reliability, simplicity, low maintenance and zero-cost operation.

The final product should require virtually no technical involvement from me after initial setup.