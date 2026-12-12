import { EditorState } from '../../../components/content-editor/editor-state';
import { Component, inject, OnInit, signal } from '@angular/core';
import { GrooveJrService } from '../../../services/groove-jr.service';
import { ActivatedRoute, Router } from '@angular/router';
import { GrooveJrContent } from '../../../models/data-models';
import { GrooveJrFormComponent } from '../../../components/groove-jr-form/groove-jr-form.component';

@Component({
  selector: 'app-edit-groove-jr-content',
  standalone: true,
  imports: [GrooveJrFormComponent],
  templateUrl: './edit-groove-jr-content.component.html',
  styleUrl: './edit-groove-jr-content.component.css',
})
export class EditGrooveJrContentComponent implements OnInit {
  private readonly grooveJrService = inject(GrooveJrService);
  private readonly route = inject(ActivatedRoute);
  readonly state = new EditorState();
  private readonly router = inject(Router);

  grooveJrContent = signal<GrooveJrContent | undefined>(undefined);

  ngOnInit() {
    this.route.paramMap.subscribe(params => {
      const id = params.get('id');
      if (id) {
        this.grooveJrService.getGrooveJrContentById(id).then(content => {
          this.grooveJrContent.set(content);
        }).catch(() => this.state.loadError.set(true));
      }
    });
  }

  updateContent(content: GrooveJrContent) {
    return this.state.save(() => this.grooveJrService.updateGrooveJrContent(content), () => this.goBack());
  }

  goBack() {
    this.router.navigate(['/groovejr']);
  }
}
