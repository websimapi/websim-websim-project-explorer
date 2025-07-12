class WebSimExplorer {
    constructor() {
        this.currentUser = null;
        this.currentProject = null;
        this.currentRevision = null;
        this.conversationHistory = [];
        this.userProjects = [];
        this.currentProjectRevisions = [];
        this.currentRevisionFiles = [];
        
        this.init();
    }

    async init() {
        await this.loadCurrentUser();
        this.setupEventListeners();
        await this.loadUserProjects();
    }

    async loadCurrentUser() {
        try {
            this.currentUser = await window.websim.getUser();
            this.updateUserInfo();
        } catch (error) {
            console.error('Failed to load user:', error);
        }
    }

    updateUserInfo() {
        const userInfo = document.getElementById('userInfo');
        if (this.currentUser) {
            userInfo.innerHTML = `
                <img src="https://images.websim.com/avatar/${this.currentUser.username}" 
                     alt="${this.currentUser.username}" 
                     style="width: 32px; height: 32px; border-radius: 50%; margin-right: 0.5rem;">
                <span>@${this.currentUser.username}</span>
            `;
        }
    }

    setupEventListeners() {
        // Load project button
        document.getElementById('loadProject').addEventListener('click', () => {
            this.loadProjectFromInput();
        });

        // Enter key for project input
        document.getElementById('projectInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.loadProjectFromInput();
            }
        });

        // Project filter
        document.getElementById('projectFilter').addEventListener('input', (e) => {
            this.filterProjects(e.target.value);
        });

        // Chat functionality
        document.getElementById('sendMessage').addEventListener('click', () => {
            this.sendChatMessage();
        });

        document.getElementById('chatInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.sendChatMessage();
            }
        });

        // Fullscreen button
        document.getElementById('fullscreenBtn').addEventListener('click', () => {
            this.toggleFullscreen();
        });

        // Context select change
        document.getElementById('contextSelect').addEventListener('change', (e) => {
            this.handleContextChange(e.target.value);
        });
    }

    async loadUserProjects() {
        if (!this.currentUser) return;

        try {
            const response = await fetch(`/api/v1/users/${this.currentUser.username}/projects?first=50`);
            const data = await response.json();
            
            this.userProjects = data.projects.data;
            this.renderProjectsList();
        } catch (error) {
            console.error('Failed to load user projects:', error);
            this.showError('Failed to load your projects');
        }
    }

    renderProjectsList() {
        const projectsList = document.getElementById('projectsList');
        
        if (this.userProjects.length === 0) {
            projectsList.innerHTML = '<div class="loading">No projects found</div>';
            return;
        }

        projectsList.innerHTML = this.userProjects.map(item => `
            <div class="project-item" data-project-id="${item.project.id}">
                <h4>${item.project.title || 'Untitled Project'}</h4>
                <p>${item.project.description || 'No description'}</p>
                <small>Updated: ${new Date(item.project.updated_at).toLocaleDateString()}</small>
            </div>
        `).join('');

        // Add click handlers
        projectsList.querySelectorAll('.project-item').forEach(item => {
            item.addEventListener('click', () => {
                const projectId = item.dataset.projectId;
                this.loadProject(projectId);
                
                // Update active state
                projectsList.querySelectorAll('.project-item').forEach(p => p.classList.remove('active'));
                item.classList.add('active');
            });
        });
    }

    filterProjects(query) {
        const items = document.querySelectorAll('.project-item');
        const searchTerm = query.toLowerCase();

        items.forEach(item => {
            const title = item.querySelector('h4').textContent.toLowerCase();
            const description = item.querySelector('p').textContent.toLowerCase();
            
            if (title.includes(searchTerm) || description.includes(searchTerm)) {
                item.style.display = 'block';
            } else {
                item.style.display = 'none';
            }
        });
    }

    async loadProjectFromInput() {
        const input = document.getElementById('projectInput');
        const value = input.value.trim();
        
        if (!value) return;

        let projectId = value;
        
        // Extract project ID from URL
        if (value.includes('websim.com')) {
            const urlMatch = value.match(/\/p\/([a-z0-9_-]{20})/);
            if (urlMatch) {
                projectId = urlMatch[1];
            } else {
                // Try slug format
                const slugMatch = value.match(/websim\.com\/(@[^\/]+)\/([^\/]+)/);
                if (slugMatch) {
                    const username = slugMatch[1].substring(1);
                    const slug = slugMatch[2];
                    projectId = await this.getProjectIdFromSlug(username, slug);
                }
            }
        }

        if (projectId) {
            await this.loadProject(projectId);
            input.value = '';
        } else {
            this.showError('Invalid WebSim URL or project ID');
        }
    }

    async getProjectIdFromSlug(username, slug) {
        try {
            const response = await fetch(`/api/v1/users/${username}/slugs/${slug}`);
            if (!response.ok) {
                throw new Error(`Could not find project with slug: ${username}/${slug}`);
            }
            const data = await response.json();
            return data.project.id;
        } catch (error) {
            console.error('Failed to get project from slug:', error);
            return null;
        }
    }

    async loadProject(projectId) {
        try {
            // Load project details
            const projectResponse = await fetch(`/api/v1/projects/${projectId}`);
            const projectData = await projectResponse.json();
            
            this.currentProject = projectData.project;
            this.currentRevision = projectData.project_revision;
            const currentSite = projectData.site;

            // Load project revisions
            const revisionsResponse = await fetch(`/api/v1/projects/${projectId}/revisions?first=50`);
            const revisionsData = await revisionsResponse.json();
            this.currentProjectRevisions = revisionsData.revisions.data;

            this.renderProjectInfo(this.currentProjectRevisions);
            this.showProjectPanel();
            
            // Load the latest version in iframe
            if (this.currentRevision) {
                const slug = this.currentProject.slug;
                const username = this.currentProject.created_by.username;
                const version = this.currentRevision.version;
                let viewerUrl;

                if (slug && username) {
                    viewerUrl = `https://${slug}--${username}.on.websim.com/?v=${version}`;
                } else {
                    viewerUrl = currentSite?.versioned_link_url || `/api/v1/projects/${this.currentProject.id}/revisions/${this.currentRevision.version}/html`;
                }

                this.loadProjectInViewer(viewerUrl, this.currentRevision.version);
                this.setActiveVersion(this.currentRevision.id); // Set initial active version
            }

        } catch (error) {
            console.error('Failed to load project:', error);
            this.showError('Failed to load project');
        }
    }

    renderProjectInfo(revisions) {
        const projectInfo = document.getElementById('projectInfo');
        const projectTitle = document.getElementById('projectTitle');
        const projectAuthor = document.getElementById('projectAuthor');
        const projectDate = document.getElementById('projectDate');
        const projectDescription = document.getElementById('projectDescription');
        const versionsList = document.getElementById('versionsList');

        projectTitle.textContent = this.currentProject.title || 'Untitled Project';
        projectAuthor.innerHTML = `
            <img src="https://images.websim.com/avatar/${this.currentProject.created_by.username}" 
                 alt="${this.currentProject.created_by.username}" 
                 style="width: 20px; height: 20px; border-radius: 50%; margin-right: 0.5rem;">
            @${this.currentProject.created_by.username}
        `;
        projectDate.textContent = new Date(this.currentProject.created_at).toLocaleDateString();
        projectDescription.textContent = this.currentProject.description || 'No description available';

        // Render versions
        versionsList.innerHTML = revisions.map(item => {
            const revision = item.project_revision;
            const site = item.site;
            
            const slug = this.currentProject.slug;
            const username = this.currentProject.created_by.username;
            const version = revision.version;
            let viewerUrl;

            if (slug && username) {
                 viewerUrl = `https://${slug}--${username}.on.websim.com/?v=${version}`;
            } else {
                viewerUrl = site?.versioned_link_url || `/api/v1/projects/${this.currentProject.id}/revisions/${revision.version}/html`;
            }
            
            return `
                <div class="version-item ${revision.id === this.currentRevision?.id ? 'active' : ''}" 
                     data-version="${revision.version}" 
                     data-revision-id="${revision.id}"
                     data-viewer-url="${viewerUrl}">
                    <div class="version-header">
                        <span class="version-number">Version ${revision.version}</span>
                        <span class="version-date">${new Date(revision.created_at).toLocaleDateString()}</span>
                    </div>
                    <div class="version-prompt">${site?.prompt?.text || 'No prompt available'}</div>
                </div>
            `;
        }).join('');

        // Add click handlers for versions
        versionsList.querySelectorAll('.version-item').forEach(item => {
            item.addEventListener('click', () => {
                const version = parseInt(item.dataset.version);
                const revisionId = item.dataset.revisionId;
                const viewerUrl = item.dataset.viewerUrl;
                
                this.loadProjectInViewer(viewerUrl, version);
                this.setActiveVersion(revisionId);
                
                // Update active state
                versionsList.querySelectorAll('.version-item').forEach(v => v.classList.remove('active'));
                item.classList.add('active');
            });
        });
    }

    showProjectPanel() {
        document.getElementById('welcomeState').style.display = 'none';
        document.getElementById('projectInfo').style.display = 'block';
    }

    loadProjectInViewer(url, version) {
        const iframe = document.getElementById('projectViewer');
        const iframeContainer = document.getElementById('iframeContainer');
        const viewerTitle = document.getElementById('viewerTitle');
        
        iframe.src = url;

        viewerTitle.textContent = `${this.currentProject.title || 'Project'} - Version ${version}`;
        iframeContainer.style.display = 'block';
    }

    setActiveVersion(revisionId) {
        const activeRevisionData = this.currentProjectRevisions.find(r => r.project_revision.id === revisionId);
        if (activeRevisionData) {
            this.currentRevision = activeRevisionData.project_revision;
        }
        
        // Reset file context when version changes
        this.currentRevisionFiles = [];
        this.handleContextChange(document.getElementById('contextSelect').value);
    }

    async sendChatMessage() {
        const chatInput = document.getElementById('chatInput');
        const message = chatInput.value.trim();
        
        if (!message) return;

        // Add user message to chat
        this.addChatMessage(message, 'user');
        chatInput.value = '';

        // Add a temporary "thinking" message
        const thinkingMessage = this.addChatMessage('Thinking...', 'ai');
        thinkingMessage.classList.add('thinking');

        // Get AI response
        try {
            const context = await this.buildChatContext();
            const aiResponse = await this.getAIResponse(message, context);
            // Update the "thinking" message with the actual response
            thinkingMessage.querySelector('.message-content').textContent = aiResponse;
            thinkingMessage.classList.remove('thinking');
        } catch (error) {
            console.error('Failed to get AI response:', error);
            thinkingMessage.querySelector('.message-content').textContent = 'Sorry, I encountered an error. Please try again.';
            thinkingMessage.classList.remove('thinking');
        }
    }

    addChatMessage(message, type) {
        const chatMessages = document.getElementById('chatMessages');
        const messageDiv = document.createElement('div');
        messageDiv.className = `${type}-message`;
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        contentDiv.textContent = message;
        
        messageDiv.appendChild(contentDiv);
        chatMessages.appendChild(messageDiv);
        
        // Scroll to bottom
        chatMessages.scrollTop = chatMessages.scrollHeight;
        return messageDiv;
    }

    async buildChatContext() {
        const contextType = document.getElementById('contextSelect').value;
        let context = '';

        if (this.currentProject) {
            context += `Project: ${this.currentProject.title || 'Untitled'}\n`;
            context += `Description: ${this.currentProject.description || 'No description'}\n`;
            context += `Author: ${this.currentProject.created_by.username}\n`;
            context += `Created: ${new Date(this.currentProject.created_at).toLocaleDateString()}\n`;
        }

        if (this.currentRevision) {
             context += `Current Version: ${this.currentRevision.version}\n`;
             context += `Version Created: ${new Date(this.currentRevision.created_at).toLocaleDateString()}\n\n`;
        }

        if (contextType === 'full' && this.currentRevision) {
            await this.fetchRevisionFiles(); // ensures file list is loaded
            context += '\n\n--- Full Project Code ---\n';
            
            for (const file of this.currentRevisionFiles) {
                if (file.content === undefined) {
                   await this.fetchFileContent(file);
                }
                context += `\n--- File: ${file.path} ---\n`;
                context += file.content;
                context += `\n--- End File: ${file.path} ---\n`;
            }

        } else if (contextType === 'files' && this.currentRevision) {
            const fileSelect = document.getElementById('fileSelect');
            const selectedFilePath = fileSelect.value;
            
            if (selectedFilePath) {
                await this.fetchRevisionFiles(); // ensures file list is loaded
                const selectedFile = this.currentRevisionFiles.find(f => f.path === selectedFilePath);
                if (selectedFile) {
                    if(selectedFile.content === undefined) {
                        await this.fetchFileContent(selectedFile);
                    }
                    context += `\n\n--- Code from ${selectedFile.path} ---\n`;
                    context += selectedFile.content;
                    context += `\n--- End Code from ${selectedFile.path} ---\n`;
                }
            } else {
                 context += '\n\n[No file selected for context.]\n';
            }
        }

        return context;
    }

    async getAIResponse(message, context) {
        const newMessage = {
            role: "user",
            content: message,
        };
        
        this.conversationHistory.push(newMessage);
        this.conversationHistory = this.conversationHistory.slice(-10);

        const systemMessage = {
            role: "system",
            content: `You are a helpful assistant analyzing WebSim projects. Here's the context about the current project:

${context}

Help the user understand the project, its code, evolution, and answer any questions they have about it.`
        };

        const completion = await websim.chat.completions.create({
            messages: [
                systemMessage,
                ...this.conversationHistory,
            ],
        });

        const response = completion.content;
        this.conversationHistory.push(completion);
        
        return response;
    }

    toggleFullscreen() {
        const iframe = document.getElementById('projectViewer');
        
        if (!document.fullscreenElement) {
            iframe.requestFullscreen().catch(err => {
                console.error('Error attempting to enable fullscreen:', err);
            });
        } else {
            document.exitFullscreen();
        }
    }

    showError(message) {
        // Simple error display - could be enhanced with a toast system
        alert(message);
    }

    async handleContextChange(contextType) {
        const fileContextContainer = document.getElementById('fileContextContainer');
        const fileSelect = document.getElementById('fileSelect');
        
        if (contextType === 'files' && this.currentRevision) {
            fileContextContainer.style.display = 'flex';
            
            if (this.currentRevisionFiles.length === 0) {
                fileSelect.innerHTML = `<option>Loading files...</option>`;
                await this.fetchRevisionFiles();
            }

            if (this.currentRevisionFiles.length > 0) {
                fileSelect.innerHTML = this.currentRevisionFiles.map(file => 
                    `<option value="${file.path}">${file.path}</option>`
                ).join('');
            } else {
                fileSelect.innerHTML = `<option>No files found.</option>`;
            }
            
        } else {
            fileContextContainer.style.display = 'none';
        }
    }

    async fetchRevisionFiles() {
        if (!this.currentRevision || this.currentRevisionFiles.length > 0) {
            return; // Already fetched or no revision selected
        }

        try {
            const response = await fetch(`/api/v1/projects/${this.currentProject.id}/revisions/${this.currentRevision.version}/assets`);
            if (!response.ok) {
                 throw new Error(`HTTP error! status: ${response.status}`);
            }
            const data = await response.json();
            // Store assets list, content will be fetched on demand
            this.currentRevisionFiles = data.assets || []; 
        } catch (error) {
            console.error('Failed to fetch revision files:', error);
            this.currentRevisionFiles = []; // Reset on error
            this.showError('Could not load the list of files for the selected version.');
        }
    }

    async fetchFileContent(file) {
        if (!this.currentRevision || !file || file.content !== undefined) {
            return; // Already has content or invalid file
        }

        try {
            const response = await fetch(`/api/v1/projects/${this.currentProject.id}/revisions/${this.currentRevision.version}/assets/${encodeURIComponent(file.path)}/content`);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const data = await response.json();
            file.content = data.content;
        } catch (error) {
            console.error(`Failed to fetch content for ${file.path}:`, error);
            file.content = `// Error: Could not load content for ${file.path}`;
        }
    }
}

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    new WebSimExplorer();
});