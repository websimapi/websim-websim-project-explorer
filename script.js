class WebSimExplorer {
    constructor() {
        this.currentUser = null;
        this.currentProject = null;
        this.currentRevision = null;
        this.conversationHistory = [];
        this.userProjects = [];
        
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

            // Load project revisions
            const revisionsResponse = await fetch(`/api/v1/projects/${projectId}/revisions?first=50`);
            const revisionsData = await revisionsResponse.json();

            this.renderProjectInfo(revisionsData.revisions.data);
            this.showProjectPanel();
            
            // Load the latest version in iframe
            if (this.currentRevision) {
                this.loadProjectInViewer(projectId, this.currentRevision.version);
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
            
            return `
                <div class="version-item ${revision.id === this.currentRevision?.id ? 'active' : ''}" 
                     data-version="${revision.version}" 
                     data-revision-id="${revision.id}">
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
                
                this.loadProjectInViewer(this.currentProject.id, version);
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

    loadProjectInViewer(projectId, version) {
        const iframe = document.getElementById('projectViewer');
        const iframeContainer = document.getElementById('iframeContainer');
        const viewerTitle = document.getElementById('viewerTitle');
        
        // Add loading state
        viewerTitle.textContent = `Loading Version ${version}...`;
        
        // Add proper origin and route parameters for correct rendering
        const origin = encodeURIComponent(window.location.origin);
        const route = encodeURIComponent(JSON.stringify({
            type: "project",
            id: projectId,
            version: version
        }));
        
        // Clear any existing content first
        iframe.src = 'about:blank';
        
        // Add error handling
        iframe.onload = () => {
            viewerTitle.textContent = `${this.currentProject.title || 'Project'} - Version ${version}`;
            console.log('Project loaded successfully');
        };
        
        iframe.onerror = (error) => {
            console.error('Failed to load project in iframe:', error);
            viewerTitle.textContent = `Error loading Version ${version}`;
        };
        
        // Set the source with a small delay to ensure proper loading
        setTimeout(() => {
            iframe.src = `/api/v1/projects/${projectId}/revisions/${version}/html?__websim_origin=${origin}&__websim_route=${route}`;
        }, 100);
        
        iframeContainer.style.display = 'block';
    }

    setActiveVersion(revisionId) {
        // Find and set the current revision
        // This would be used for AI context
        this.currentRevisionId = revisionId;
    }

    async sendChatMessage() {
        const chatInput = document.getElementById('chatInput');
        const message = chatInput.value.trim();
        
        if (!message) return;

        // Add user message to chat
        this.addChatMessage(message, 'user');
        chatInput.value = '';

        // Get AI response
        try {
            const context = this.buildChatContext();
            const aiResponse = await this.getAIResponse(message, context);
            this.addChatMessage(aiResponse, 'ai');
        } catch (error) {
            console.error('Failed to get AI response:', error);
            this.addChatMessage('Sorry, I encountered an error. Please try again.', 'ai');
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
    }

    buildChatContext() {
        const contextType = document.getElementById('contextSelect').value;
        let context = '';

        if (this.currentProject) {
            context += `Project: ${this.currentProject.title || 'Untitled'}\n`;
            context += `Description: ${this.currentProject.description || 'No description'}\n`;
            context += `Author: ${this.currentProject.created_by.username}\n`;
            context += `Created: ${new Date(this.currentProject.created_at).toLocaleDateString()}\n\n`;
        }

        if (contextType === 'version' && this.currentRevision) {
            context += `Current Version: ${this.currentRevision.version}\n`;
            context += `Version Created: ${new Date(this.currentRevision.created_at).toLocaleDateString()}\n`;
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
}

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    new WebSimExplorer();
});