import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { GLOBAL_VARIABLE_REPOSITORY } from '@ubs-platform/notify-repository';
import type {
    IGlobalVariableModel,
    IGlobalVariableRepository,
} from '@ubs-platform/notify-repository';

// import { GlobalVariableRenameDTO } from '../dto/global-variable-rename';
import {
    GlobalVariableDTO,
    GlobalVariableRenameDTO,
    GlobalVariableWriteDTO,
    VariableExpansion,
} from '@ubs-platform/notify-common';
@Injectable()
export class GlobalVariableService {
    constructor(
        @Inject(GLOBAL_VARIABLE_REPOSITORY)
        private readonly repository: IGlobalVariableRepository,
    ) {}

    async rename(body: GlobalVariableRenameDTO) {
        const variable = await this.repository.rename(body._id, body.name);
        if (variable) {
            return this.toDto(variable);
        }
        throw new NotFoundException('not-found.global-variable');
    }

    async dublicate(id: any) {
        const variable = await this.repository.findById(id);
        if (variable) {
            const newVar = await this.repository.create(
                variable.name + ' ' + new Date().toISOString(),
                { ...variable.values },
            );
            return this.toDto(newVar);
        }
        throw new NotFoundException('not-found.global-variable');
    }

    toDto(a?: IGlobalVariableModel): GlobalVariableDTO | null {
        if (a == null) {
            return null;
        }
        return {
            id: a._id.toString(),
            name: a.name.toString(),
            values: a.values,
        };
    }

    toDtoList(list: IGlobalVariableModel[]): GlobalVariableDTO[] {
        return list.map((a) => {
            return this.toDto(a)!;
        });
    }

    async fetchAll() {
        return this.toDtoList(await this.repository.findAll());
    }

    async deleteTranslation() {}

    async editOne(variable: GlobalVariableWriteDTO) {
        console.info(variable.name, variable.language);
        const saved = await this.repository.setValue(
            variable.name,
            variable.language || '_',
            variable.value || undefined,
        );
        return this.toDto(saved);
    }

    async findByName(name: string) {
        return await this.repository.findByName(name);
    }

    public async globalVariableApply({ text, language }: VariableExpansion) {
        let textNew = text;
        const TOKEN_START_INDEX = 9;
        const TOKEN_END_INDEX = 2;
        // const text = 'Dear {user},  {your_need} please do not forget {your_need}';
        const variableRegex = /(\{\{global:[0-9\w-_]*\}\})/g;
        // const ac = variableRegex.exec(text);
        const matches = text.matchAll(variableRegex);
        const variableList: string[] = [];
        let variableWithCurlyPhantesisPre;
        do {
            variableWithCurlyPhantesisPre = matches.next()?.value?.[0];
            if (
                variableWithCurlyPhantesisPre &&
                !variableList.includes(variableWithCurlyPhantesisPre)
            ) {
                variableList.push(variableWithCurlyPhantesisPre);
            }
        } while (variableWithCurlyPhantesisPre != null);
        for (let index = 0; index < variableList.length; index++) {
            const variableWithCurlyPhantesis = variableList[index];
            const variableName = variableWithCurlyPhantesis.substring(
                TOKEN_START_INDEX,
                variableWithCurlyPhantesis.length - TOKEN_END_INDEX,
            );
            console.info(variableName);
            const globalVar = (await this.findByName(variableName))?.values!;
            let variableValue = this.getTranslation(globalVar, language!);
            if (variableValue) {
                textNew = textNew
                    .split(variableWithCurlyPhantesis)
                    .join(`${variableValue}`);
            }
        }
        return textNew;
        // console.info(variableList);
    }

    private getTranslation(
        globalVar: { language: string; value: string }[],
        language: string,
    ) {
        console.info(language);
        return globalVar
            ? globalVar[language] ||
                  globalVar[process.env.UNOTIFY_DEFAULT_LANGUAGE || 'en-us'] ||
                  globalVar['en-us']
            : '';
    }
}
